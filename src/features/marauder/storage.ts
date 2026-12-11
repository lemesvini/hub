import Storage from "expo-sqlite/kv-store";

const DEVICE = "marauder.device";

/** `id` é o UUID que o iPhone criou para a placa, não o MAC dela. */
export type Device = { id: string; name: string | null };

export function loadDevice(): Device | null {
  try {
    return JSON.parse(Storage.getItemSync(DEVICE) ?? "null") as Device | null;
  } catch {
    return null;
  }
}

export function saveDevice(device: Device) {
  Storage.setItemSync(DEVICE, JSON.stringify(device));
}
