import ExpoModulesCore

public class BleUartModule: Module {
  private let link = BleUartLink()

  public func definition() -> ModuleDefinition {
    Name("BleUart")

    Events("onBluetoothState", "onDiscover", "onLinkStatus", "onLine")

    OnCreate {
      link.onBluetoothState = { [weak self] state in
        self?.sendEvent("onBluetoothState", ["state": state])
      }
      link.onDiscover = { [weak self] id, name, rssi in
        self?.sendEvent("onDiscover", ["id": id, "name": name, "rssi": rssi])
      }
      link.onLinkStatus = { [weak self] id, status, error in
        var event: [String: Any?] = ["id": id, "status": status]
        if let error { event["error"] = error }
        self?.sendEvent("onLinkStatus", event)
      }
      link.onLine = { [weak self] line in
        self?.sendEvent("onLine", ["line": line])
      }
    }

    OnDestroy {
      link.shutdown()
    }

    Function("start") {
      link.start()
    }

    Function("getBluetoothState") { () -> String in
      link.bluetoothState
    }

    Function("startScan") {
      do {
        try link.startScan()
      } catch let error as BleUartError {
        throw Exception(name: "BleUartError", description: error.message, code: error.code)
      }
    }

    Function("stopScan") {
      link.stopScan()
    }

    AsyncFunction("connect") { (id: String, timeoutMs: Double, promise: Promise) in
      link.connect(id: id, timeoutMs: timeoutMs) { Self.settle(promise, $0) }
    }

    Function("disconnect") {
      link.disconnect()
    }

    AsyncFunction("writeLine") { (text: String, promise: Promise) in
      link.writeLine(text) { Self.settle(promise, $0) }
    }
  }

  private static func settle(_ promise: Promise, _ error: BleUartError?) {
    if let error {
      promise.reject(error.code, error.message)
    } else {
      promise.resolve(nil)
    }
  }
}
