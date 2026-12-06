import Accelerate
import AVFoundation
import Speech

enum RecorderError: LocalizedError {
  case alreadyRecording
  case notRecording
  case noInput

  var errorDescription: String? {
    switch self {
    case .alreadyRecording: return "Já existe uma gravação em andamento"
    case .notRecording: return "Nenhuma gravação em andamento"
    case .noInput: return "Microfone indisponível"
    }
  }
}

/// Uma entrada só (o microfone) alimenta três saídas: o arquivo m4a, o volume
/// pra onda e a transcrição. Assim não há disputa pela sessão de áudio.
///
/// Fluxo de um buffer: entrada (formato do hardware) → mono 48 kHz → arquivo
/// e volume → formato da transcrição → transcriber.
final class VoiceRecorder: @unchecked Sendable {
  struct Result {
    let durationMs: Double
    let transcript: Transcript
  }

  /// `transcriptionError` diz por que não há transcrição; nil se ela subiu.
  struct StartResult {
    let transcriptionError: String?
  }

  /// Volumes (0–1) a cada ~25 ms e a duração gravada até agora.
  var onLevels: (([Double], Double) -> Void)?
  var onTranscript: ((String) -> Void)?
  /// A transcrição parou no meio da gravação (o áudio continua).
  var onTranscriptError: ((String) -> Void)?
  /// O sistema pausou a gravação (ligação, Siri, outro app pegou o áudio).
  var onInterrupted: (() -> Void)?

  private static let fileFormat = AVAudioFormat(
    commonFormat: .pcmFormatFloat32, sampleRate: 48_000, channels: 1, interleaved: false)!
  private static let levelChunk = 1_200 // 25 ms a 48 kHz

  private let engine = AVAudioEngine()
  // Protege o que o thread do tap e as chamadas do JS mexem ao mesmo tempo.
  private let lock = NSLock()
  private var file: AVAudioFile?
  private var fileURL: URL?
  private var transcriber: LiveTranscriber?
  private var fileConverter: AVAudioConverter?
  private var speechConverter: AVAudioConverter?
  private var framesWritten: AVAudioFramePosition = 0

  /// Tem uma gravação aberta (gravando ou pausada).
  private var isActive = false
  /// O microfone está capturando agora.
  private var isCapturing = false
  private var observers: [NSObjectProtocol] = []

  // MARK: - Permissões

  static func requestPermissions() async -> [String: Bool] {
    let microphone: Bool
    if #available(iOS 17.0, *) {
      microphone = await AVAudioApplication.requestRecordPermission()
    } else {
      microphone = await withCheckedContinuation { continuation in
        AVAudioSession.sharedInstance().requestRecordPermission { continuation.resume(returning: $0) }
      }
    }
    let speech = await withCheckedContinuation { continuation in
      SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0 == .authorized) }
    }
    return ["microphone": microphone, "speech": speech]
  }

  // MARK: - Controle

  /// Abre o arquivo, prepara a transcrição e começa a capturar. Sem
  /// transcrição, só o áudio é gravado, e o resultado diz o motivo.
  func start(url: URL, locale: Locale) async throws -> StartResult {
    guard !isActive else { throw RecorderError.alreadyRecording }

    // Antes de abrir o microfone: na primeira vez o modelo do idioma é baixado.
    var transcriber: LiveTranscriber?
    var transcriptionError: String? = "precisa do iOS 26"
    if #available(iOS 26.0, *) {
      do {
        transcriber = try await SpeechAnalyzerTranscriber.start(
          locale: locale,
          onText: { [weak self] text in self?.onTranscript?(text) },
          onFailure: { [weak self] message in self?.onTranscriptError?(message) }
        )
        transcriptionError = nil
      } catch {
        print("[voice-recorder] gravando sem transcrição: \(error)")
        transcriptionError = error.localizedDescription
      }
    }

    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP])
      try session.setActive(true)

      try FileManager.default.createDirectory(
        at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      let file = try AVAudioFile(
        forWriting: url,
        settings: [
          AVFormatIDKey: kAudioFormatMPEG4AAC,
          AVSampleRateKey: Self.fileFormat.sampleRate,
          AVNumberOfChannelsKey: 1,
          AVEncoderBitRateKey: 96_000,
        ],
        commonFormat: .pcmFormatFloat32,
        interleaved: false
      )

      lock.withLock {
        self.file = file
        self.fileURL = url
        self.transcriber = transcriber
        self.framesWritten = 0
      }
      try installTap()
      try startEngine()
      isActive = true
      observeSession()
      return StartResult(transcriptionError: transcriptionError)
    } catch {
      _ = await transcriber?.finish()
      teardown()
      try? FileManager.default.removeItem(at: url)
      throw error
    }
  }

  func pause() {
    guard isActive, isCapturing else { return }
    engine.pause()
    isCapturing = false
  }

  func resume() throws {
    guard isActive else { throw RecorderError.notRecording }
    guard !isCapturing else { return }
    // Depois de uma interrupção a sessão volta inativa.
    try AVAudioSession.sharedInstance().setActive(true)
    try startEngine()
  }

  /// Fecha o arquivo e devolve a duração e a transcrição final.
  func stop() async throws -> Result {
    guard isActive else { throw RecorderError.notRecording }
    stopCapture()
    let transcriber = lock.withLock { self.transcriber }
    let transcript = await transcriber?.finish() ?? .empty
    let durationMs = lock.withLock { Double(framesWritten) / Self.fileFormat.sampleRate * 1_000 }
    teardown()
    return Result(durationMs: durationMs, transcript: transcript)
  }

  /// Para tudo e apaga o arquivo.
  func cancel() async {
    guard isActive else { return }
    stopCapture()
    let (transcriber, url) = lock.withLock { (self.transcriber, self.fileURL) }
    _ = await transcriber?.finish()
    teardown()
    if let url { try? FileManager.default.removeItem(at: url) }
  }

  // MARK: - Captura

  private func installTap() throws {
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else { throw RecorderError.noInput }
    input.removeTap(onBus: 0)
    // O formato do hardware pode ter mudado (fone, Bluetooth).
    lock.withLock { fileConverter = nil }
    input.installTap(onBus: 0, bufferSize: 2_048, format: format) { [weak self] buffer, _ in
      self?.process(buffer)
    }
  }

  private func startEngine() throws {
    engine.prepare()
    try engine.start()
    isCapturing = true
  }

  private func stopCapture() {
    engine.stop()
    engine.inputNode.removeTap(onBus: 0)
    isCapturing = false
  }

  /// Fecha o arquivo (o AVAudioFile termina de escrever ao ser liberado) e
  /// devolve a sessão de áudio pros outros apps.
  private func teardown() {
    stopCapture()
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers.removeAll()
    lock.withLock {
      file = nil
      fileURL = nil
      transcriber = nil
      fileConverter = nil
      speechConverter = nil
    }
    isActive = false
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func process(_ buffer: AVAudioPCMBuffer) {
    lock.lock()
    guard let file else {
      lock.unlock()
      return
    }
    guard let mono = Self.convert(buffer, to: Self.fileFormat, using: &fileConverter) else {
      lock.unlock()
      return
    }
    do {
      try file.write(from: mono)
    } catch {
      print("[voice-recorder] erro ao escrever o áudio: \(error)")
    }
    framesWritten += AVAudioFramePosition(mono.frameLength)
    let durationMs = Double(framesWritten) / Self.fileFormat.sampleRate * 1_000
    if let transcriber, let speech = Self.convert(mono, to: transcriber.format, using: &speechConverter) {
      transcriber.append(speech)
    }
    lock.unlock()

    onLevels?(Self.levels(of: mono), durationMs)
  }

  // MARK: - Sessão de áudio

  private func observeSession() {
    let center = NotificationCenter.default

    observers.append(center.addObserver(
      forName: AVAudioSession.interruptionNotification, object: nil, queue: nil
    ) { [weak self] note in
      guard let self, self.isActive,
            let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
            AVAudioSession.InterruptionType(rawValue: raw) == .began,
            self.isCapturing
      else { return }
      // O sistema já parou o engine; quem retoma é o usuário (tap no touchpad).
      self.engine.pause()
      self.isCapturing = false
      self.onInterrupted?()
    })

    // Troca de rota (fone, Bluetooth) para o engine e muda o formato da entrada.
    observers.append(center.addObserver(
      forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil
    ) { [weak self] _ in
      guard let self, self.isActive else { return }
      let wasCapturing = self.isCapturing
      self.isCapturing = false
      do {
        try self.installTap()
        if wasCapturing { try self.startEngine() }
      } catch {
        print("[voice-recorder] não deu pra religar o microfone: \(error)")
        self.onInterrupted?()
      }
    })
  }

  // MARK: - Utilitários

  /// Converte entre formatos (taxa, canais), reaproveitando o conversor pra
  /// manter o estado do resampler entre buffers.
  private static func convert(
    _ buffer: AVAudioPCMBuffer, to format: AVAudioFormat, using converter: inout AVAudioConverter?
  ) -> AVAudioPCMBuffer? {
    if buffer.format == format { return buffer }
    if converter == nil || converter?.inputFormat != buffer.format || converter?.outputFormat != format {
      converter = AVAudioConverter(from: buffer.format, to: format)
      converter?.downmix = true
    }
    guard let converter else { return nil }

    let ratio = format.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 32
    guard let output = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return nil }

    var consumed = false
    var error: NSError?
    let status = converter.convert(to: output, error: &error) { _, inputStatus in
      if consumed {
        // noDataNow (e não endOfStream) deixa o conversor pronto pro próximo buffer.
        inputStatus.pointee = .noDataNow
        return nil
      }
      consumed = true
      inputStatus.pointee = .haveData
      return buffer
    }
    if status == .error {
      print("[voice-recorder] erro na conversão: \(error?.localizedDescription ?? "?")")
      return nil
    }
    return output
  }

  /// RMS de cada pedaço de 25 ms, em dB, levado pra 0–1 (-50 dB → 0, -5 dB → 1).
  private static func levels(of buffer: AVAudioPCMBuffer) -> [Double] {
    guard let samples = buffer.floatChannelData?[0] else { return [] }
    let count = Int(buffer.frameLength)
    var levels: [Double] = []
    var start = 0
    while start < count {
      let length = min(levelChunk, count - start)
      var rms: Float = 0
      vDSP_rmsqv(samples + start, 1, &rms, vDSP_Length(length))
      let db = 20 * log10(max(rms, 1e-6))
      levels.append(Double(min(max((db + 50) / 45, 0), 1)))
      start += length
    }
    return levels
  }
}
