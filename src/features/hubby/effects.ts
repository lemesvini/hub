// Efeitos em volta do rosto do Hubby (partículas pequenas) e os trancos do
// rosto inteiro. Quem dispara: reactions.ts (carinho/socos) e hubby-store
// (feliz/triste). Quem desenha: components/face-effects.tsx.
import { useSyncExternalStore } from "react";
import {
  Easing,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { faceKickRot, faceKickScale, faceKickX, faceKickY } from "./layout";

export type EffectKind =
  | "confete"
  | "superconfete"
  | "impacto"
  | "raiva"
  | "estrelas"
  | "feliz"
  | "triste";

/**
 * `side`: de que lado veio (−1 esquerda, 1 direita), pro impacto.
 * `power`: 0–1, quanto o carinho já carregou (mais e maiores confetes).
 */
export type Effect = {
  id: number;
  kind: EffectKind;
  side: number;
  power: number;
};

/** Quanto tempo cada efeito fica na tela (ms); depois sai da lista sozinho. */
export const EFFECT_MS: Record<EffectKind, number> = {
  confete: 1000,
  superconfete: 1500,
  impacto: 420,
  raiva: 800,
  estrelas: 2600,
  feliz: 1000,
  triste: 1900,
};

let effects: Effect[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

export function useEffects() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => effects,
  );
}

export function emitEffect(kind: EffectKind, side = 0, power = 0) {
  const effect = { id: nextId++, kind, side, power };
  // Estrelas: uma roda só por vez (renova o tempo em vez de empilhar).
  effects = [
    ...(kind === "estrelas"
      ? effects.filter((e) => e.kind !== "estrelas")
      : effects),
    effect,
  ].slice(-16);
  notify();
  setTimeout(() => {
    effects = effects.filter((e) => e.id !== effect.id);
    notify();
  }, EFFECT_MS[kind]);

  if (kind === "feliz") jump();
  if (kind === "triste") droop();
  if (kind === "superconfete") superPop();
}

/** Super do carinho: o rosto cresce de uma vez e volta. */
function superPop() {
  faceKickY.value = withSequence(
    withTiming(-18, { duration: 140, easing: OUT }),
    back(420),
  );
  faceKickScale.value = withSequence(
    withTiming(1.4, { duration: 140, easing: OUT }),
    backTo1(420),
  );
}

/** Carregando: um tremido pro lado, maior quanto mais carregado. */
export function shiver(level: number) {
  const dx = (Math.random() < 0.5 ? -1 : 1) * (1 + 4 * level);
  faceKickX.value = withSequence(withTiming(dx, { duration: 35 }), back(90));
}

// Movimento seco, sem mola: vai rápido e volta desacelerando, sem rebote.
const OUT = Easing.out(Easing.cubic);
const back = (duration: number) => withTiming(0, { duration, easing: OUT });
const backTo1 = (duration: number) => withTiming(1, { duration, easing: OUT });

/** Feliz: o rosto dá um pulo e cresce, e desce de volta. */
function jump() {
  faceKickY.value = withSequence(
    withTiming(-14, { duration: 120, easing: OUT }),
    back(260),
  );
  faceKickScale.value = withSequence(
    withTiming(1.2, { duration: 120, easing: OUT }),
    backTo1(260),
  );
}

/** Triste: o rosto afunda e encolhe, fica um tempo assim e volta devagar. */
function droop() {
  faceKickY.value = withSequence(
    withTiming(8, { duration: 240, easing: OUT }),
    withDelay(1100, back(500)),
  );
  faceKickScale.value = withSequence(
    withTiming(0.9, { duration: 240, easing: OUT }),
    withDelay(1100, backTo1(500)),
  );
}

/** Soco: tranco pro lado oposto ao do dedo, inclina e amassa, e volta. */
export function kick(side: number, hard: boolean) {
  const dir = side < 0 ? 1 : -1;
  const hit = { duration: 40 };
  faceKickX.value = withSequence(
    withTiming(dir * (hard ? 28 : 18), hit),
    back(hard ? 320 : 240),
  );
  faceKickRot.value = withSequence(
    withTiming(dir * (hard ? 16 : 9), hit),
    back(hard ? 320 : 240),
  );
  faceKickScale.value = withSequence(
    withTiming(hard ? 0.66 : 0.8, hit),
    backTo1(hard ? 320 : 240),
  );
}
