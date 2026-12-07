import ExpoModulesCore
import Foundation

public class FileBackupModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FileBackup")

    // Marca um arquivo como fora do backup do iCloud. Arquivos grandes que dá
    // pra baixar de novo (ex.: modelo do Hubby) ficam em Documents sem pesar no
    // backup. Aceita "file://..." ou caminho absoluto.
    Function("exclude") { (uri: String) throws in
      var url = uri.hasPrefix("file://")
        ? URL(string: uri) ?? URL(fileURLWithPath: uri)
        : URL(fileURLWithPath: uri)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
    }

    Function("isExcluded") { (uri: String) throws -> Bool in
      let url = uri.hasPrefix("file://")
        ? URL(string: uri) ?? URL(fileURLWithPath: uri)
        : URL(fileURLWithPath: uri)
      return try url.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup ?? false
    }
  }
}
