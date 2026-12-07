import * as Crypto from "expo-crypto";
import { useSyncExternalStore } from "react";
import { cancelReminder, scheduleReminder } from "./reminders";
import * as storage from "./storage";
import type { ListItem, UserList } from "./types";

type State = {
  lists: UserList[];
  /** Lista que o botão ← do deck abre (e onde o ↓ cria itens). */
  shortcutId: string | null;
};

export function newId() {
  return Crypto.randomUUID();
}

// Primeira vez: Compras (no atalho) e Tarefas já vêm prontas.
function seed(): State {
  const compras: UserList = {
    id: newId(),
    name: "Compras",
    icon: "cart.fill",
    fields: [{ id: newId(), name: "Qtd", type: "int" }],
    items: [],
  };
  const tarefas: UserList = {
    id: newId(),
    name: "Tarefas",
    icon: "checklist",
    fields: [],
    items: [],
  };
  const seeded = { lists: [compras, tarefas], shortcutId: compras.id };
  storage.saveLists(seeded.lists);
  storage.saveShortcut(seeded.shortcutId);
  return seeded;
}

function initialState(): State {
  const lists = storage.loadLists();
  if (lists == null) return seed();
  return { lists, shortcutId: storage.loadShortcut() };
}

let state = initialState();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  if (patch.lists) storage.saveLists(state.lists);
  if ("shortcutId" in patch) storage.saveShortcut(state.shortcutId);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLists() {
  return useSyncExternalStore(subscribe, () => state);
}

/** Estado atual fora do React (ex.: intenções do Hubby). */
export function getListsSnapshot() {
  return state;
}

export function getList(id: string) {
  return state.lists.find((l) => l.id === id);
}

// ── Listas ───────────────────────────────────────────────

/** Cria ou atualiza. Valores de campos removidos somem dos itens. */
export function saveList(list: Omit<UserList, "items">) {
  const existing = getList(list.id);
  const fieldIds = new Set(list.fields.map((f) => f.id));
  const items = (existing?.items ?? []).map((item) => ({
    ...item,
    values: Object.fromEntries(
      Object.entries(item.values).filter(([id]) => fieldIds.has(id)),
    ),
  }));
  const saved: UserList = { ...list, items };
  const lists = existing
    ? state.lists.map((l) => (l.id === list.id ? saved : l))
    : [...state.lists, saved];
  set({ lists });
}

export function deleteList(id: string) {
  getList(id)?.items.forEach(cancelItemReminder);
  set({
    lists: state.lists.filter((l) => l.id !== id),
    shortcutId: state.shortcutId === id ? null : state.shortcutId,
  });
}

export function setShortcut(id: string) {
  set({ shortcutId: id });
}

// ── Itens ────────────────────────────────────────────────

// Item apagado ou feito não lembra mais; desmarcado com horário futuro volta a lembrar.
function cancelItemReminder(item: ListItem) {
  if (item.remindAt) cancelReminder(item.id);
}

function updateItems(listId: string, fn: (items: ListItem[]) => ListItem[]) {
  set({
    lists: state.lists.map((l) =>
      l.id === listId ? { ...l, items: fn(l.items) } : l,
    ),
  });
}

/** Cria (no topo) ou atualiza. */
export function saveItem(listId: string, item: ListItem) {
  updateItems(listId, (items) =>
    items.some((i) => i.id === item.id)
      ? items.map((i) => (i.id === item.id ? item : i))
      : [item, ...items],
  );
}

export function deleteItem(listId: string, itemId: string) {
  const item = getList(listId)?.items.find((i) => i.id === itemId);
  if (item) cancelItemReminder(item);
  updateItems(listId, (items) => items.filter((i) => i.id !== itemId));
}

export function toggleItem(listId: string, itemId: string) {
  const list = getList(listId);
  const item = list?.items.find((i) => i.id === itemId);
  if (list && item?.remindAt) {
    if (!item.done) cancelReminder(item.id);
    else
      void scheduleReminder({
        itemId: item.id,
        title: item.title ?? list.name,
        listName: list.name,
        listId,
        at: item.remindAt,
      });
  }
  updateItems(listId, (items) =>
    items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
  );
}

export function clearDone(listId: string) {
  getList(listId)
    ?.items.filter((i) => i.done)
    .forEach(cancelItemReminder);
  updateItems(listId, (items) => items.filter((i) => !i.done));
}
