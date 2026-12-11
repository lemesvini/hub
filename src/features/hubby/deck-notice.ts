// Notificação passageira no lugar da caixa de texto do item do Hubby no deck.
// Estado fora do React, como o hubby-store.
import type { ImageSource } from "expo-image";
import { useSyncExternalStore } from "react";
import { doneHaptic } from "../../../modules/touch-haptics";

export type DeckNotice = {
  image: ImageSource | number;
  title: string;
  text: string;
  /** Toque na notificação, no lugar de abrir o Hubby digitando. */
  onPress?: () => void;
};

/** Parada na tela, e o tempo de sair (ver DeckNoticePill). */
export const NOTICE_HOLD_MS = 4500;
export const NOTICE_LEAVE_MS = 600;

let notice: DeckNotice | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: DeckNotice | null) {
  if (timer) clearTimeout(timer);
  timer = next ? setTimeout(() => set(null), NOTICE_HOLD_MS + NOTICE_LEAVE_MS) : null;
  notice = next;
  listeners.forEach((l) => l());
}

export function showDeckNotice(next: DeckNotice) {
  doneHaptic();
  set(next);
}

/** Toque na faixa da caixa de texto: `false` se não havia notificação. */
export function pressDeckNotice(): boolean {
  if (!notice?.onPress) return false;
  const { onPress } = notice;
  set(null);
  onPress();
  return true;
}

export function useDeckNotice() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => notice,
  );
}
