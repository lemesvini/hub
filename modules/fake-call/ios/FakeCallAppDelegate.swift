import ExpoModulesCore

/// Cria o PKPushRegistry no launch. Quando um push VoIP abre o app fechado,
/// o iOS entrega o push ao registry que existir nesse momento — antes do JS
/// carregar. Sem registry, a chamada não é reportada e o iOS mata o app.
public class FakeCallAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    FakeCallManager.shared.start()
    return true
  }
}
