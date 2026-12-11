import AVFoundation
import FluidAudio
import Foundation
import UIKit

/// Separa quem fala em cada trecho de um áudio já gravado, no aparelho, com o
/// pipeline offline do FluidAudio. Os modelos vêm embutidos no app
/// (`DiarizationModels/`) e nada vai pra rede.
actor SpeakerDiarizer {
  static let shared = SpeakerDiarizer()

  struct Segment {
    /// 0, 1, 2… na ordem em que cada pessoa fala pela primeira vez.
    let speaker: Int
    let startMs: Double
    let endMs: Double

    var dictionary: [String: Any] {
      ["speaker": speaker, "startMs": startMs, "endMs": endMs]
    }
  }

  /// Abaixo disso o FluidAudio falha ou erra muito (doc do FluidAudio).
  private static let minimumSeconds = 3.0

  /// Modelos carregados uma vez por abertura do app.
  private var manager: OfflineDiarizerManager?

  func diarize(url: URL) async throws -> [Segment] {
    guard try Self.durationSeconds(of: url) >= Self.minimumSeconds else { return [] }

    // Se o usuário sair do app logo depois de salvar, pede tempo ao sistema
    // pra terminar. Se o tempo acabar, o memo fica "pending" e a fila do JS
    // tenta de novo na próxima abertura.
    let background = await BackgroundTask(name: "separacao-de-falantes")
    defer { Task { @MainActor in background.end() } }

    let manager = try await preparedManager()
    // Lê o arquivo mapeado em disco, convertendo pra 16 kHz mono, em vez de
    // carregar o áudio inteiro na memória (doc do FluidAudio).
    let result = try await manager.process(url)
    return Self.normalize(result.segments)
  }

  private func preparedManager() async throws -> OfflineDiarizerManager {
    if let manager { return manager }

    // Antes de tocar em qualquer loader: um modelo faltando vira erro em vez
    // de download.
    ModelHub.offlineMode = true

    // `OfflineDiarizerModels.load` + `initialize` em vez de `prepareModels`:
    // se o carregamento falha, `prepareModels` tenta apagar a pasta e baixar
    // de novo. Aqui o erro só sobe.
    let models = try await OfflineDiarizerModels.load(from: try Self.modelsDirectory())
    if let manager { return manager }

    var config = OfflineDiarizerConfig()
    // 32 (padrão) tem pico de ~400 MB e pode matar o app no iPhone; 8 fica em
    // ~100 MB com o mesmo resultado (doc do FluidAudio).
    config.segmentation.batchSize = 8
    // Sensibilidade pra separar vozes: no padrão (0.07), conversa curta vira
    // uma pessoa só. Acima disso, com threshold ou Fb menores, começa a
    // dividir a mesma pessoa em duas.
    config.clustering.warmStartFa = 0.15
    let manager = OfflineDiarizerManager(config: config)
    manager.initialize(models: models)
    self.manager = manager
    return manager
  }

  /// Pasta `DiarizationModels` dentro do app (a que contém
  /// `speaker-diarization/`), empacotada pelo podspec. O nome da subpasta é o
  /// `Repo.diarizer.folderName` do FluidAudio: o nome do repo sem "-coreml".
  private static func modelsDirectory() throws -> URL {
    for bundle in [Bundle.main, Bundle(for: BundleToken.self)] {
      if let url = bundle.url(forResource: "DiarizationModels", withExtension: nil) {
        return url
      }
    }
    throw SpeakerDiarizerError.modelsMissing
  }

  private static func durationSeconds(of url: URL) throws -> Double {
    let file = try AVAudioFile(forReading: url)
    return Double(file.length) / file.processingFormat.sampleRate
  }

  /// Troca os IDs do FluidAudio por 0, 1, 2… na ordem de primeira aparição.
  private static func normalize(_ segments: [TimedSpeakerSegment]) -> [Segment] {
    var ids: [String: Int] = [:]
    return segments
      .sorted { $0.startTimeSeconds < $1.startTimeSeconds }
      .map { segment in
        let speaker: Int
        if let known = ids[segment.speakerId] {
          speaker = known
        } else {
          speaker = ids.count
          ids[segment.speakerId] = speaker
        }
        return Segment(
          speaker: speaker,
          startMs: Double(segment.startTimeSeconds) * 1000,
          endMs: Double(segment.endTimeSeconds) * 1000
        )
      }
  }
}

enum SpeakerDiarizerError: LocalizedError {
  case modelsMissing

  var errorDescription: String? {
    switch self {
    case .modelsMissing:
      return "Modelos de separação de falantes não encontrados no app."
    }
  }
}

private final class BundleToken {}

@MainActor
private final class BackgroundTask {
  private var id: UIBackgroundTaskIdentifier = .invalid

  init(name: String) {
    id = UIApplication.shared.beginBackgroundTask(withName: name) { [weak self] in
      MainActor.assumeIsolated { self?.end() }
    }
  }

  func end() {
    guard id != .invalid else { return }
    UIApplication.shared.endBackgroundTask(id)
    id = .invalid
  }
}
