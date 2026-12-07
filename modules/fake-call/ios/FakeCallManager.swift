import AVFoundation
import CallKit
import PushKit

/// Contato do payload do push ou do `callNow`. Mesmo formato do `FakeCaller` do JS.
struct FakeCaller {
  let id: String
  let name: String
  let phone: String?
  let ringtone: String?
  let video: Bool
  let voiceFile: String?

  /// Nunca falha: um push VoIP sempre tem que virar chamada, mesmo com dados ruins.
  init(dictionary: [AnyHashable: Any]?) {
    let d = dictionary ?? [:]
    func text(_ key: String) -> String? {
      guard let value = (d[key] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
            !value.isEmpty else { return nil }
      return value
    }
    id = text("id") ?? ""
    name = text("name") ?? "Desconhecido"
    phone = text("phone")
    ringtone = text("ringtone")
    video = d["video"] as? Bool ?? false
    voiceFile = text("voiceFile")
  }
}

/// Dono do CXProvider e do PKPushRegistry. Usar só na main thread.
final class FakeCallManager: NSObject {
  static let shared = FakeCallManager()

  private static let tokenKey = "fake-call.voip-token"

  var onCallAnswered: ((_ callId: String, _ callerId: String) -> Void)?
  var onCallEnded: ((_ callId: String, _ callerId: String) -> Void)?

  /// Lido de qualquer thread (UserDefaults é thread-safe).
  var voipToken: String? {
    UserDefaults.standard.string(forKey: Self.tokenKey)
  }

  private let provider: CXProvider
  private var registry: PKPushRegistry?
  private var calls: [UUID: FakeCaller] = [:]
  private var answeredCall: UUID?
  private var player: AVAudioPlayer?

  private override init() {
    let config = CXProviderConfiguration()
    // A chamada falsa não aparece nas Recentes do app Telefone.
    config.includesCallsInRecents = false
    config.supportedHandleTypes = [.phoneNumber, .generic]
    config.supportsVideo = true
    config.maximumCallGroups = 1
    config.maximumCallsPerCallGroup = 1
    provider = CXProvider(configuration: config)
    super.init()
    provider.setDelegate(self, queue: nil)
  }

  /// Chamado no launch (AppDelegate) e de novo quando o módulo JS sobe; só a primeira vale.
  func start() {
    guard registry == nil else { return }
    let registry = PKPushRegistry(queue: .main)
    registry.delegate = self
    registry.desiredPushTypes = [.voIP]
    self.registry = registry
  }

  func reportIncoming(_ caller: FakeCaller, completion: (() -> Void)? = nil) {
    // Trocar a configuração com chamada ativa pode atrapalhar a chamada em andamento.
    if calls.isEmpty { applyRingtone(caller.ringtone) }

    let update = CXCallUpdate()
    update.localizedCallerName = caller.name
    if let phone = caller.phone {
      update.remoteHandle = CXHandle(type: .phoneNumber, value: phone)
    } else {
      update.remoteHandle = CXHandle(type: .generic, value: caller.name)
    }
    update.hasVideo = caller.video
    update.supportsHolding = false
    update.supportsGrouping = false
    update.supportsUngrouping = false
    update.supportsDTMF = false

    let uuid = UUID()
    calls[uuid] = caller
    provider.reportNewIncomingCall(with: uuid, update: update) { error in
      DispatchQueue.main.async {
        if let error {
          NSLog("[FakeCall] reportNewIncomingCall falhou: %@", error.localizedDescription)
          self.calls[uuid] = nil
        }
        completion?()
      }
    }
  }

  private func applyRingtone(_ ringtone: String?) {
    guard let config = provider.configuration.copy() as? CXProviderConfiguration else { return }
    // nil = toque padrão do iPhone. Também volta ao padrão, para não herdar o toque da chamada anterior.
    guard config.ringtoneSound != ringtone else { return }
    config.ringtoneSound = ringtone
    provider.configuration = config
  }

  private func playVoice() {
    guard let uuid = answeredCall, let file = calls[uuid]?.voiceFile else { return }
    let url = URL.documentsDirectory
      .appendingPathComponent("fake-call", isDirectory: true)
      .appendingPathComponent(file)
    do {
      let player = try AVAudioPlayer(contentsOf: url)
      player.prepareToPlay()
      player.play()
      self.player = player
    } catch {
      NSLog("[FakeCall] não deu para tocar %@: %@", url.path, error.localizedDescription)
    }
  }

  private func stopVoice() {
    player?.stop()
    player = nil
  }
}

extension FakeCallManager: PKPushRegistryDelegate {
  func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
    guard type == .voIP else { return }
    let token = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
    UserDefaults.standard.set(token, forKey: Self.tokenKey)
    NSLog("[FakeCall] token VoIP: %@", token)
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    guard type == .voIP else { return }
    UserDefaults.standard.removeObject(forKey: Self.tokenKey)
  }

  func pushRegistry(
    _ registry: PKPushRegistry,
    didReceiveIncomingPushWith payload: PKPushPayload,
    for type: PKPushType,
    completion: @escaping () -> Void
  ) {
    // Reportar ao CallKit antes de retornar — senão o iOS mata o app.
    let caller = FakeCaller(dictionary: payload.dictionaryPayload["caller"] as? [AnyHashable: Any])
    reportIncoming(caller, completion: completion)
  }
}

extension FakeCallManager: CXProviderDelegate {
  func providerDidReset(_ provider: CXProvider) {
    stopVoice()
    calls.removeAll()
    answeredCall = nil
  }

  func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
    let caller = calls[action.callUUID]
    // Só configura; quem ativa a sessão é o CallKit (didActivate).
    // playAndRecord sai pelo alto-falante de cima, como numa ligação; vídeo sai pelo de baixo.
    try? AVAudioSession.sharedInstance().setCategory(
      .playAndRecord,
      mode: caller?.video == true ? .videoChat : .voiceChat
    )
    answeredCall = action.callUUID
    action.fulfill()
    onCallAnswered?(action.callUUID.uuidString, caller?.id ?? "")
  }

  func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
    playVoice()
  }

  func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
    stopVoice()
  }

  func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
    if answeredCall == action.callUUID {
      stopVoice()
      answeredCall = nil
    }
    let caller = calls.removeValue(forKey: action.callUUID)
    action.fulfill()
    onCallEnded?(action.callUUID.uuidString, caller?.id ?? "")
  }
}
