import CoreHaptics
import ExpoModulesCore

public class TouchHapticsModule: Module {
  private var engine: CHHapticEngine?
  // O sistema para o engine quando o app vai para background ou o servidor de
  // haptics reinicia; nesses casos ele é religado no próximo play.
  private var needsStart = true

  public func definition() -> ModuleDefinition {
    Name("TouchHaptics")

    OnCreate {
      self.createEngine()
    }

    OnDestroy {
      self.engine?.stop()
    }

    // Toca um padrão no formato AHAP (JSON), montado no lado JS.
    Function("play") { (ahap: String) throws in
      try self.play(ahap)
    }
  }

  private func createEngine() {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    guard let engine = try? CHHapticEngine() else { return }
    engine.playsHapticsOnly = true
    engine.stoppedHandler = { [weak self] _ in self?.needsStart = true }
    engine.resetHandler = { [weak self] in self?.needsStart = true }
    self.engine = engine
    try? startIfNeeded()
  }

  private func startIfNeeded() throws {
    guard let engine, needsStart else { return }
    try engine.start()
    needsStart = false
  }

  private func play(_ ahap: String) throws {
    guard let engine, let data = ahap.data(using: .utf8) else { return }
    try startIfNeeded()
    try engine.playPattern(from: data)
  }
}
