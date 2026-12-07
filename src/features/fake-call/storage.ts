import Storage from "expo-sqlite/kv-store";
import type { ActiveCall, FakeCaller } from "./types";

// Contatos fake ficam só no aparelho. O padrão é guardado à parte (e não
// como flag em cada contato) para nunca existirem dois padrões.
const CALLERS = "fake-call.callers";
const DEFAULT = "fake-call.default";
const ACTIVE = "fake-call.active";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function loadCallers(): FakeCaller[] | null {
  return read<FakeCaller[] | null>(CALLERS, null);
}

export function saveCallers(callers: FakeCaller[]) {
  Storage.setItemSync(CALLERS, JSON.stringify(callers));
}

export function loadDefaultId(): string | null {
  return Storage.getItemSync(DEFAULT);
}

export function saveDefaultId(id: string | null) {
  if (id) Storage.setItemSync(DEFAULT, id);
  else Storage.removeItemSync(DEFAULT);
}

export function loadActive(): ActiveCall | null {
  return read<ActiveCall | null>(ACTIVE, null);
}

export function saveActive(active: ActiveCall | null) {
  if (active) Storage.setItemSync(ACTIVE, JSON.stringify(active));
  else Storage.removeItemSync(ACTIVE);
}
