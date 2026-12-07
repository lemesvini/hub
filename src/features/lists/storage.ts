import Storage from "expo-sqlite/kv-store";
import type { UserList } from "./types";

// Listas ficam só no aparelho.
const LISTS = "lists.lists";
const SHORTCUT = "lists.shortcut";
// Versão antiga guardava { left, right }; só a esquerda sobreviveu.
const OLD_SHORTCUTS = "lists.shortcuts";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function loadLists(): UserList[] | null {
  return read<UserList[] | null>(LISTS, null);
}

export function saveLists(lists: UserList[]) {
  Storage.setItemSync(LISTS, JSON.stringify(lists));
}

export function loadShortcut(): string | null {
  return Storage.getItemSync(SHORTCUT) ?? read<{ left?: string | null } | null>(OLD_SHORTCUTS, null)?.left ?? null;
}

export function saveShortcut(id: string | null) {
  if (id) Storage.setItemSync(SHORTCUT, id);
  else Storage.removeItemSync(SHORTCUT);
}
