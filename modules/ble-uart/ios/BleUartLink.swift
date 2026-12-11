import CoreBluetooth
import Foundation

struct BleUartError: Error {
  let code: String
  let message: String

  static let bluetoothOff = BleUartError(code: "ERR_BLUETOOTH_OFF", message: "O Bluetooth não está ligado ou liberado.")
  static let busy = BleUartError(code: "ERR_BUSY", message: "Já existe uma conexão aberta ou em andamento.")
  static let notFound = BleUartError(code: "ERR_NOT_FOUND", message: "O iPhone não conhece esse aparelho. Procure de novo.")
  static let timeout = BleUartError(code: "ERR_TIMEOUT", message: "A placa não respondeu a tempo.")
  static let disconnected = BleUartError(code: "ERR_DISCONNECTED", message: "A placa está desconectada.")
  static let noUart = BleUartError(code: "ERR_NO_UART", message: "O aparelho não tem o serviço Nordic UART esperado.")
  static let invalidLine = BleUartError(code: "ERR_INVALID_LINE", message: "A linha não pode ter quebra de linha.")
  static let lineTooLong = BleUartError(code: "ERR_LINE_TOO_LONG", message: "A linha não cabe numa escrita só.")

  static func system(_ error: Error) -> BleUartError {
    BleUartError(code: "ERR_BLUETOOTH", message: error.localizedDescription)
  }
}

/// Linhas de texto sobre o Nordic UART Service, com um aparelho por vez.
/// Todo o estado mora em `queue`, a mesma fila em que o CoreBluetooth chama os delegates.
final class BleUartLink: NSObject {
  typealias Completion = (BleUartError?) -> Void

  private enum Phase { case idle, connecting, discovering, ready }

  private static let service = CBUUID(string: "6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
  /// iPhone -> placa.
  private static let rx = CBUUID(string: "6E400002-B5A3-F393-E0A9-E50E24DCCA9E")
  /// Placa -> iPhone.
  private static let tx = CBUUID(string: "6E400003-B5A3-F393-E0A9-E50E24DCCA9E")
  private static let maxBuffer = 8 * 1024

  // Definir antes de start(). São chamados na fila do Bluetooth.
  var onBluetoothState: ((_ state: String) -> Void)?
  var onDiscover: ((_ id: String, _ name: String?, _ rssi: Int) -> Void)?
  var onLinkStatus: ((_ id: String, _ status: String, _ error: String?) -> Void)?
  var onLine: ((_ line: String) -> Void)?

  private let queue = DispatchQueue(label: "hub.ble-uart")
  private var manager: CBCentralManager?

  private var found: [UUID: CBPeripheral] = [:]
  /// Aparelhos já avisados nesta busca, e se o nome já foi junto.
  private var announced: [UUID: Bool] = [:]

  private var phase = Phase.idle
  /// Referência forte: se o objeto for desalocado, o iOS cancela a conexão.
  private var peripheral: CBPeripheral?
  private var rxCharacteristic: CBCharacteristic?
  private var connectCompletion: Completion?
  private var connectTimeout: DispatchWorkItem?

  private var buffer = Data()
  private var writes: [(data: Data, done: Completion)] = []
  private var writing = false

  // MARK: - API

  func start() {
    queue.async {
      if let manager = self.manager {
        self.onBluetoothState?(manager.state.name)
      } else {
        self.manager = CBCentralManager(delegate: self, queue: self.queue)
      }
    }
  }

  var bluetoothState: String {
    queue.sync {
      if let manager { return manager.state.name }
      // Dá para saber que a permissão foi negada sem criar o manager.
      switch CBCentralManager.authorization {
      case .denied, .restricted: return CBManagerState.unauthorized.name
      default: return CBManagerState.unknown.name
      }
    }
  }

  func startScan() throws {
    try queue.sync {
      guard let manager, manager.state == .poweredOn else { throw BleUartError.bluetoothOff }
      announced.removeAll()
      manager.stopScan()
      manager.scanForPeripherals(withServices: [Self.service])
    }
  }

  func stopScan() {
    queue.async { self.stopScanning() }
  }

  func connect(id: String, timeoutMs: Double, completion: @escaping Completion) {
    queue.async {
      guard let manager = self.manager, manager.state == .poweredOn else { return completion(.bluetoothOff) }
      guard let uuid = UUID(uuidString: id) else { return completion(.notFound) }

      if let current = self.peripheral {
        let alreadyReady = current.identifier == uuid && self.phase == .ready
        return completion(alreadyReady ? nil : .busy)
      }
      guard let target = self.found[uuid] ?? manager.retrievePeripherals(withIdentifiers: [uuid]).first else {
        return completion(.notFound)
      }

      self.stopScanning()
      self.peripheral = target
      self.phase = .connecting
      self.connectCompletion = completion
      target.delegate = self

      // A tentativa de conexão do iOS não expira sozinha.
      let timeout = DispatchWorkItem { [weak self = self] in self?.close(.timeout) }
      self.connectTimeout = timeout
      self.queue.asyncAfter(deadline: .now() + max(0, timeoutMs) / 1000, execute: timeout)

      self.onLinkStatus?(id, "connecting", nil)
      manager.connect(target)
    }
  }

  func disconnect() {
    queue.async { self.close(nil) }
  }

  func writeLine(_ text: String, completion: @escaping Completion) {
    queue.async {
      guard self.phase == .ready, let peripheral = self.peripheral else { return completion(.disconnected) }
      // A placa trata cada \n como fim de um pedido.
      let bytes = Data(text.utf8)
      guard !bytes.contains(0x0A) else { return completion(.invalidLine) }
      let data = bytes + [0x0A]
      guard data.count <= peripheral.maximumWriteValueLength(for: .withResponse) else {
        return completion(.lineTooLong)
      }
      self.writes.append((data, completion))
      self.writeNext()
    }
  }

  /// O módulo morreu (ex.: reload do JS): solta a placa para ela voltar a anunciar.
  func shutdown() {
    queue.async {
      self.onBluetoothState = nil
      self.onDiscover = nil
      self.onLinkStatus = nil
      self.onLine = nil
      self.stopScanning()
      self.close(nil)
    }
  }

  // MARK: - Interno (sempre na fila)

  private func stopScanning() {
    // Fora de poweredOn o CoreBluetooth reclama de uso indevido.
    if let manager, manager.state == .poweredOn { manager.stopScan() }
  }

  private func isCurrent(_ other: CBPeripheral) -> Bool {
    other.identifier == peripheral?.identifier
  }

  private func writeNext() {
    guard !writing, let next = writes.first, let peripheral, let rxCharacteristic else { return }
    writing = true
    peripheral.writeValue(next.data, for: rxCharacteristic, type: .withResponse)
  }

  /// Encerra a conexão ou a tentativa. `error` nil = foi o app que pediu.
  private func close(_ error: BleUartError?) {
    guard let peripheral else { return }
    let connectDone = connectCompletion
    let pendingWrites = writes

    connectTimeout?.cancel()
    connectTimeout = nil
    connectCompletion = nil
    phase = .idle
    self.peripheral = nil
    rxCharacteristic = nil
    buffer.removeAll()
    writes.removeAll()
    writing = false

    peripheral.delegate = nil
    if let manager, manager.state == .poweredOn { manager.cancelPeripheralConnection(peripheral) }

    if let error { NSLog("[ble-uart] conexão encerrada: %@", error.message) }
    let reason = error ?? .disconnected
    connectDone?(reason)
    for write in pendingWrites { write.done(reason) }
    onLinkStatus?(peripheral.identifier.uuidString, "disconnected", error?.message)
  }

  private func receive(_ data: Data) {
    // Junta os bytes antes de decodificar: um acento pode vir partido entre duas notificações.
    buffer.append(data)
    while let end = buffer.firstIndex(of: 0x0A) {
      let line = buffer[buffer.startIndex..<end].filter { $0 != 0x0D }
      buffer.removeSubrange(buffer.startIndex...end)
      if !line.isEmpty { onLine?(String(decoding: line, as: UTF8.self)) }
    }
    if buffer.count > Self.maxBuffer {
      NSLog("[ble-uart] %d bytes sem fim de linha, descartados", buffer.count)
      buffer.removeAll()
    }
  }
}

// MARK: - CBCentralManagerDelegate

extension BleUartLink: CBCentralManagerDelegate {
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    NSLog("[ble-uart] bluetooth: %@", central.state.name)
    if central.state != .poweredOn {
      // Desligar o Bluetooth invalida os aparelhos já encontrados.
      found.removeAll()
      close(.bluetoothOff)
    }
    onBluetoothState?(central.state.name)
  }

  func centralManager(
    _ central: CBCentralManager,
    didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any],
    rssi RSSI: NSNumber
  ) {
    let id = peripheral.identifier
    let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? peripheral.name
    // O nome pode chegar só na resposta da busca, depois do primeiro anúncio.
    if let hadName = announced[id], hadName || name == nil { return }
    announced[id] = name != nil
    found[id] = peripheral
    onDiscover?(id.uuidString, name, RSSI.intValue)
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    guard isCurrent(peripheral), phase == .connecting else { return }
    phase = .discovering
    peripheral.discoverServices([Self.service])
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    guard isCurrent(peripheral) else { return }
    close(error.map(BleUartError.system) ?? .disconnected)
  }

  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    // Em .connecting é o aviso atrasado da conexão anterior, não desta tentativa.
    guard isCurrent(peripheral), phase != .connecting else { return }
    close(error.map(BleUartError.system) ?? .disconnected)
  }
}

// MARK: - CBPeripheralDelegate

extension BleUartLink: CBPeripheralDelegate {
  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard isCurrent(peripheral) else { return }
    if let error { return close(.system(error)) }
    guard let service = peripheral.services?.first(where: { $0.uuid == Self.service }) else { return close(.noUart) }
    peripheral.discoverCharacteristics([Self.rx, Self.tx], for: service)
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard isCurrent(peripheral) else { return }
    if let error { return close(.system(error)) }
    guard let rx = service.characteristics?.first(where: { $0.uuid == Self.rx }),
          let tx = service.characteristics?.first(where: { $0.uuid == Self.tx }) else { return close(.noUart) }
    rxCharacteristic = rx
    peripheral.setNotifyValue(true, for: tx)
  }

  func peripheral(
    _ peripheral: CBPeripheral,
    didUpdateNotificationStateFor characteristic: CBCharacteristic,
    error: Error?
  ) {
    guard isCurrent(peripheral), characteristic.uuid == Self.tx else { return }
    if let error { return close(.system(error)) }
    guard characteristic.isNotifying, phase == .discovering else { return }

    phase = .ready
    connectTimeout?.cancel()
    connectTimeout = nil
    let done = connectCompletion
    connectCompletion = nil
    onLinkStatus?(peripheral.identifier.uuidString, "ready", nil)
    done?(nil)
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    guard isCurrent(peripheral), characteristic.uuid == Self.tx, error == nil, let data = characteristic.value else {
      return
    }
    receive(data)
  }

  func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
    guard isCurrent(peripheral), writing, !writes.isEmpty else { return }
    let finished = writes.removeFirst()
    writing = false
    finished.done(error.map(BleUartError.system))
    writeNext()
  }

  func peripheral(_ peripheral: CBPeripheral, didModifyServices invalidatedServices: [CBService]) {
    guard isCurrent(peripheral), invalidatedServices.contains(where: { $0.uuid == Self.service }) else { return }
    close(.noUart)
  }
}

private extension CBManagerState {
  /// Mesmos nomes do `BluetoothState` do JS.
  var name: String {
    switch self {
    case .resetting: return "resetting"
    case .unsupported: return "unsupported"
    case .unauthorized: return "unauthorized"
    case .poweredOff: return "poweredOff"
    case .poweredOn: return "poweredOn"
    default: return "unknown"
    }
  }
}
