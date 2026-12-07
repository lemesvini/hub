import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

/**
 * Saúde da tela do player. A tela do iPhone 15 é OLED: imagem parada por
 * horas pode marcar (burn-in). Os tempos contam a partir do último toque.
 * `null` = nunca.
 */
export type ScreenHealth = {
  /** Impede o iPhone de bloquear sozinho enquanto o player está aberto. */
  keepAwake: boolean;
  /** Desloca o conteúdo alguns pixels de tempos em tempos. */
  pixelShift: boolean;
  /** Escurece a tela. */
  dimAfter: number | null;
  /** Apaga tudo e deixa só um relógio pequeno andando pela tela. */
  restAfter: number | null;
  /** Para de segurar a tela: o iPhone bloqueia no tempo normal dele. */
  sleepAfter: number | null;
};

export const DEFAULTS: ScreenHealth = {
  keepAwake: true,
  pixelShift: true,
  dimAfter: 5,
  restAfter: 15,
  sleepAfter: 60,
};

export const OPTIONS = {
  dimAfter: [2, 5, 10, null],
  restAfter: [10, 15, 30, null],
  sleepAfter: [30, 60, 120, null],
} as const satisfies Record<string, (number | null)[]>;

const KEY = "spotify.screen-health";

function load(): ScreenHealth {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ScreenHealth>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let state = load();
const listeners = new Set<() => void>();

export function setScreenHealth(patch: Partial<ScreenHealth>) {
  state = { ...state, ...patch };
  Storage.setItemSync(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useScreenHealth() {
  return useSyncExternalStore(subscribe, () => state);
}
