import AVFoundation
import CoreMedia
import Speech

/// Uma palavra e onde ela está no áudio gravado.
struct TranscriptWord {
  var text: String
  var startMs: Double
  var endMs: Double

  var dictionary: [String: Any] {
    ["text": text, "startMs": startMs, "endMs": endMs]
  }
}

struct Transcript {
  var text: String
  var words: [TranscriptWord]

  static let empty = Transcript(text: "", words: [])
}

/// Recebe o áudio da gravação e devolve o texto conforme ele sai.
protocol LiveTranscriber: AnyObject {
  /// Formato que `append` espera; o gravador converte antes de mandar.
  var format: AVAudioFormat { get }
  func append(_ buffer: AVAudioPCMBuffer)
  /// Fecha a entrada, espera os últimos resultados e devolve a transcrição
  /// completa, com o tempo de cada palavra.
  func finish() async -> Transcript
}

enum TranscriberError: LocalizedError {
  case unsupportedLocale(String)
  case noAudioFormat

  var errorDescription: String? {
    switch self {
    case .unsupportedLocale(let id): return "Transcrição indisponível para \(id)"
    case .noAudioFormat: return "Sem formato de áudio compatível com a transcrição"
    }
  }
}

/// Transcrição no próprio aparelho com o SpeechAnalyzer (iOS 26). Sem
/// servidor e sem limite de duração.
@available(iOS 26.0, *)
final class SpeechAnalyzerTranscriber: LiveTranscriber, @unchecked Sendable {
  let format: AVAudioFormat
  private let analyzer: SpeechAnalyzer
  private let input: AsyncStream<AnalyzerInput>.Continuation
  private var resultsTask: Task<Void, Never>?

  private let lock = NSLock()
  // Trechos fechados (`isFinal`) e o trecho ainda em revisão.
  private var finalized = ""
  private var volatile = ""
  // Palavras dos trechos fechados. O tempo é o do áudio que entrou no
  // analyzer, que recebe exatamente o que vai pro arquivo (pausas não entram
  // em nenhum dos dois), então bate com o tempo do m4a.
  private var words: [TranscriptWord] = []

  private init(format: AVAudioFormat, analyzer: SpeechAnalyzer, input: AsyncStream<AnalyzerInput>.Continuation) {
    self.format = format
    self.analyzer = analyzer
    self.input = input
  }

  /// Prepara o modelo do idioma (baixa na primeira vez) e começa a ouvir.
  static func start(locale: Locale, onText: @escaping @Sendable (String) -> Void) async throws -> SpeechAnalyzerTranscriber {
    guard let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale) else {
      throw TranscriberError.unsupportedLocale(locale.identifier)
    }
    let transcriber = SpeechTranscriber(
      locale: supported,
      transcriptionOptions: [],
      reportingOptions: [.volatileResults],
      // Marca cada trecho do texto com o intervalo do áudio de onde ele saiu.
      attributeOptions: [.audioTimeRange]
    )
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      try await request.downloadAndInstall()
    }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
      throw TranscriberError.noAudioFormat
    }

    let analyzer = SpeechAnalyzer(modules: [transcriber])
    let (stream, continuation) = AsyncStream.makeStream(of: AnalyzerInput.self)
    let session = SpeechAnalyzerTranscriber(format: format, analyzer: analyzer, input: continuation)

    session.resultsTask = Task {
      do {
        for try await result in transcriber.results {
          let text = String(result.text.characters)
          let words = result.isFinal ? Self.words(in: result.text) : []
          onText(session.update(text, words: words, isFinal: result.isFinal))
        }
      } catch {
        print("[voice-recorder] transcrição parou: \(error)")
      }
    }

    try await analyzer.start(inputSequence: stream)
    return session
  }

  func append(_ buffer: AVAudioPCMBuffer) {
    input.yield(AnalyzerInput(buffer: buffer))
  }

  func finish() async -> Transcript {
    input.finish()
    do {
      try await analyzer.finalizeAndFinishThroughEndOfInput()
    } catch {
      print("[voice-recorder] erro ao finalizar a transcrição: \(error)")
    }
    // A sequência de resultados termina depois do finalize; espera os últimos.
    await resultsTask?.value
    return lock.withLock {
      // Com palavras, o texto é montado delas pra os dois baterem certinho.
      let text = words.isEmpty
        ? Self.join(finalized, volatile)
        : words.map(\.text).joined(separator: " ")
      return Transcript(text: text, words: words)
    }
  }

  /// Guarda o resultado e devolve o texto inteiro até agora.
  private func update(_ text: String, words newWords: [TranscriptWord], isFinal: Bool) -> String {
    lock.withLock {
      if isFinal {
        finalized = Self.join(finalized, text)
        words.append(contentsOf: newWords)
        volatile = ""
      } else {
        volatile = text
      }
      return Self.join(finalized, volatile)
    }
  }

  /// Quebra o texto nos trechos marcados com tempo (≈ uma palavra cada).
  /// Pontuação solta e trechos sem tempo grudam na palavra anterior.
  private static func words(in text: AttributedString) -> [TranscriptWord] {
    var words: [TranscriptWord] = []
    for run in text.runs {
      let piece = String(text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !piece.isEmpty else { continue }
      let isPunctuation = piece.unicodeScalars.allSatisfy { CharacterSet.punctuationCharacters.contains($0) }
      let range = run.audioTimeRange

      if let last = words.indices.last, isPunctuation || range == nil {
        words[last].text += (isPunctuation ? "" : " ") + piece
      } else {
        let previousEnd = words.last?.endMs ?? 0
        words.append(TranscriptWord(
          text: piece,
          startMs: range.map { $0.start.seconds * 1_000 } ?? previousEnd,
          endMs: range.map { $0.end.seconds * 1_000 } ?? previousEnd
        ))
      }
    }
    return words
  }

  private static func join(_ a: String, _ b: String) -> String {
    [a, b]
      .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty }
      .joined(separator: " ")
  }
}
