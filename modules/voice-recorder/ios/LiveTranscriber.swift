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
  case unavailable([String])

  var errorDescription: String? {
    switch self {
    case .unsupportedLocale(let id): return "idioma \(id) não suportado"
    case .noAudioFormat: return "sem formato de áudio compatível"
    case .unavailable(let reasons): return reasons.joined(separator: " · ")
    }
  }
}

/// O módulo de transcrição em uso. O SpeechTranscriber é o melhor, mas não
/// existe em todo aparelho (`isAvailable`); o DictationTranscriber é o
/// substituto que a Apple indica pra esses casos.
@available(iOS 26.0, *)
private enum Engine {
  case speech(SpeechTranscriber)
  case dictation(DictationTranscriber)

  var module: any SpeechModule {
    switch self {
    case .speech(let module): return module
    case .dictation(let module): return module
    }
  }

  var name: String {
    switch self {
    case .speech: return "SpeechTranscriber"
    case .dictation: return "DictationTranscriber"
    }
  }

  /// Candidatos em ordem de preferência.
  static func candidates(for locale: Locale) async -> (engines: [Engine], skipped: [String]) {
    var engines: [Engine] = []
    var skipped: [String] = []

    if !SpeechTranscriber.isAvailable {
      skipped.append("SpeechTranscriber indisponível neste aparelho")
    } else if let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale) {
      engines.append(.speech(SpeechTranscriber(
        locale: supported,
        transcriptionOptions: [],
        // fastResults: o texto provisório sai mais cedo, que é o que o painel
        // ao vivo precisa.
        reportingOptions: [.volatileResults, .fastResults],
        // Marca cada trecho do texto com o intervalo do áudio de onde ele saiu.
        attributeOptions: [.audioTimeRange]
      )))
    } else {
      skipped.append("SpeechTranscriber: " + TranscriberError.unsupportedLocale(locale.identifier).localizedDescription)
    }

    if let supported = await DictationTranscriber.supportedLocale(equivalentTo: locale) {
      engines.append(.dictation(DictationTranscriber(
        locale: supported,
        contentHints: [],
        transcriptionOptions: [.punctuation],
        reportingOptions: [.volatileResults, .frequentFinalization],
        attributeOptions: [.audioTimeRange]
      )))
    } else {
      skipped.append("DictationTranscriber: " + TranscriberError.unsupportedLocale(locale.identifier).localizedDescription)
    }

    return (engines, skipped)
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
  /// Fecha a entrada de propósito; erro depois disso não é falha.
  private var finishing = false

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
  /// Tenta o SpeechTranscriber e, se ele não subir, o DictationTranscriber.
  /// `onFailure` avisa se a transcrição parar no meio da gravação.
  static func start(
    locale: Locale,
    onText: @escaping @Sendable (String) -> Void,
    onFailure: @escaping @Sendable (String) -> Void
  ) async throws -> SpeechAnalyzerTranscriber {
    let (engines, skipped) = await Engine.candidates(for: locale)
    var reasons = skipped
    for engine in engines {
      do {
        let session = try await start(engine, onText: onText, onFailure: onFailure)
        print("[voice-recorder] transcrevendo com \(engine.name)")
        return session
      } catch {
        reasons.append("\(engine.name): \(error.localizedDescription)")
      }
    }
    throw TranscriberError.unavailable(reasons)
  }

  private static func start(
    _ engine: Engine,
    onText: @escaping @Sendable (String) -> Void,
    onFailure: @escaping @Sendable (String) -> Void
  ) async throws -> SpeechAnalyzerTranscriber {
    let modules = [engine.module]
    if let request = try await AssetInventory.assetInstallationRequest(supporting: modules) {
      try await request.downloadAndInstall()
    }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: modules) else {
      throw TranscriberError.noAudioFormat
    }

    let analyzer = SpeechAnalyzer(modules: modules)
    // Carrega o modelo agora, e não no primeiro buffer: sem isso o começo da
    // fala demora a aparecer.
    try await analyzer.prepareToAnalyze(in: format)

    let (stream, continuation) = AsyncStream.makeStream(of: AnalyzerInput.self)
    let session = SpeechAnalyzerTranscriber(format: format, analyzer: analyzer, input: continuation)

    let handle: @Sendable (AttributedString, Bool) -> Void = { text, isFinal in
      let words = isFinal ? Self.words(in: text) : []
      onText(session.update(String(text.characters), words: words, isFinal: isFinal))
    }
    // Começa a ler os resultados antes de mandar áudio, pra não perder nada.
    session.resultsTask = Task {
      do {
        switch engine {
        case .speech(let module):
          for try await result in module.results { handle(result.text, result.isFinal) }
        case .dictation(let module):
          for try await result in module.results { handle(result.text, result.isFinal) }
        }
      } catch {
        print("[voice-recorder] transcrição parou: \(error)")
        if !session.isFinishing { onFailure(error.localizedDescription) }
      }
    }

    try await analyzer.start(inputSequence: stream)
    return session
  }

  private var isFinishing: Bool {
    lock.withLock { finishing }
  }

  func append(_ buffer: AVAudioPCMBuffer) {
    // O conversor às vezes devolve um buffer vazio (o resampler guarda
    // amostras); não tem o que analisar nele.
    guard buffer.frameLength > 0 else { return }
    input.yield(AnalyzerInput(buffer: buffer))
  }

  func finish() async -> Transcript {
    lock.withLock { finishing = true }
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
