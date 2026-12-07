import ExpoModulesCore

public class VoiceRecorderModule: Module {
  private let recorder = VoiceRecorder()

  public func definition() -> ModuleDefinition {
    Name("VoiceRecorder")

    Events("onLevel", "onTranscript", "onTranscriptError", "onInterrupt")

    OnCreate {
      self.recorder.onLevels = { [weak self] levels, durationMs in
        self?.sendEvent("onLevel", ["levels": levels, "durationMs": durationMs])
      }
      self.recorder.onTranscript = { [weak self] text in
        self?.sendEvent("onTranscript", ["text": text])
      }
      self.recorder.onTranscriptError = { [weak self] message in
        self?.sendEvent("onTranscriptError", ["message": message])
      }
      self.recorder.onInterrupted = { [weak self] in
        self?.sendEvent("onInterrupt", [:])
      }
    }

    OnDestroy {
      let recorder = self.recorder
      Task { await recorder.cancel() }
    }

    AsyncFunction("requestPermissions") { () async -> [String: Bool] in
      await VoiceRecorder.requestPermissions()
    }

    /// `fileUri` é um file:// (ex.: `File.uri` do expo-file-system).
    AsyncFunction("start") { (fileUri: String, localeId: String) async throws -> [String: Any] in
      guard let url = URL(string: fileUri), url.isFileURL else {
        throw InvalidFileUriException(fileUri)
      }
      let result = try await self.recorder.start(url: url, locale: Locale(identifier: localeId))
      var response: [String: Any] = ["transcribing": result.transcriptionError == nil]
      if let error = result.transcriptionError { response["transcriptionError"] = error }
      return response
    }

    Function("pause") {
      self.recorder.pause()
    }

    Function("resume") {
      try self.recorder.resume()
    }

    AsyncFunction("stop") { () async throws -> [String: Any] in
      let result = try await self.recorder.stop()
      return [
        "durationMs": result.durationMs,
        "transcript": result.transcript.text,
        "words": result.transcript.words.map(\.dictionary),
      ]
    }

    AsyncFunction("cancel") { () async in
      await self.recorder.cancel()
    }

    /// Separa quem fala em cada trecho de um memo já gravado (`fileUri`, file://).
    AsyncFunction("diarize") { (fileUri: String) async throws -> [[String: Any]] in
      guard let url = URL(string: fileUri), url.isFileURL else {
        throw InvalidFileUriException(fileUri)
      }
      return try await SpeakerDiarizer.shared.diarize(url: url).map(\.dictionary)
    }
  }
}

final class InvalidFileUriException: GenericException<String> {
  override var reason: String {
    "URI de arquivo inválida: \(param)"
  }
}
