import Contacts
import ContactsUI
import ExpoModulesCore

/// Seletor de contatos nativo. Não precisa de permissão da Agenda: o iOS só
/// entrega ao app o contato (e o telefone) que a pessoa tocou.
final class ContactPicker: NSObject, CNContactPickerDelegate {
  private var promise: Promise?

  func present(from controller: UIViewController?, promise: Promise) {
    guard self.promise == nil else {
      promise.reject("ERR_PICKER_BUSY", "O seletor de contatos já está aberto.")
      return
    }
    guard let controller else {
      promise.reject("ERR_NO_VIEW_CONTROLLER", "Não deu para abrir o seletor de contatos.")
      return
    }
    self.promise = promise

    let picker = CNContactPickerViewController()
    picker.delegate = self
    picker.displayedPropertyKeys = [CNContactPhoneNumbersKey]
    // Só contatos com telefone. Com um número, já escolhe; com vários, abre o
    // cartão para escolher qual.
    picker.predicateForEnablingContact = NSPredicate(format: "phoneNumbers.@count > 0")
    picker.predicateForSelectionOfContact = NSPredicate(format: "phoneNumbers.@count == 1")
    picker.predicateForSelectionOfProperty = NSPredicate(format: "key == 'phoneNumbers'")
    controller.present(picker, animated: true)
  }

  func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
    let phone = contact.isKeyAvailable(CNContactPhoneNumbersKey) ? contact.phoneNumbers.first?.value : nil
    finish(contact, phone: phone)
  }

  func contactPicker(_ picker: CNContactPickerViewController, didSelect contactProperty: CNContactProperty) {
    finish(contactProperty.contact, phone: contactProperty.value as? CNPhoneNumber)
  }

  func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
    promise?.resolve(nil)
    promise = nil
  }

  private func finish(_ contact: CNContact, phone: CNPhoneNumber?) {
    promise?.resolve(["name": Self.name(of: contact), "phone": phone?.stringValue ?? ""])
    promise = nil
  }

  /// Ler uma chave que o picker não trouxe derruba o app, então confere antes.
  private static func name(of contact: CNContact) -> String {
    let keys = CNContactFormatter.descriptorForRequiredKeys(for: .fullName)
    if contact.areKeysAvailable([keys]), let full = CNContactFormatter.string(from: contact, style: .fullName) {
      return full
    }
    if contact.isKeyAvailable(CNContactOrganizationNameKey) {
      return contact.organizationName
    }
    return ""
  }
}
