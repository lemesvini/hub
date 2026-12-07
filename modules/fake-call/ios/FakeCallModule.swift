import ExpoModulesCore

public class FakeCallModule: Module {
  // O delegate do picker é weak: o módulo segura a instância.
  private let contactPicker = ContactPicker()

  public func definition() -> ModuleDefinition {
    Name("FakeCall")

    Events("onCallAnswered", "onCallEnded")

    OnCreate {
      let manager = FakeCallManager.shared
      DispatchQueue.main.async { manager.start() }
      manager.onCallAnswered = { [weak self] callId, callerId in
        self?.sendEvent("onCallAnswered", ["callId": callId, "callerId": callerId])
      }
      manager.onCallEnded = { [weak self] callId, callerId in
        self?.sendEvent("onCallEnded", ["callId": callId, "callerId": callerId])
      }
    }

    OnDestroy {
      FakeCallManager.shared.onCallAnswered = nil
      FakeCallManager.shared.onCallEnded = nil
    }

    Function("getVoipToken") { () -> String? in
      FakeCallManager.shared.voipToken
    }

    AsyncFunction("pickContact") { (promise: Promise) in
      self.contactPicker.present(from: self.appContext?.utilities?.currentViewController(), promise: promise)
    }.runOnQueue(.main)

    Function("callNow") { (caller: [String: Any]) in
      let parsed = FakeCaller(dictionary: caller)
      DispatchQueue.main.async {
        FakeCallManager.shared.reportIncoming(parsed)
      }
    }
  }
}
