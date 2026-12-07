// Onboarding da primeira abertura, no item do Hubby (fechado, no deck). Ele
// acorda, cumprimenta, explica que o HUB é por gestos e um dedo de mentira
// mostra os gestos no touchpad, com os haptics de verdade; o Hubby acompanha
// com os olhos e reage a cada um. Enquanto roda, todos os comandos ficam
// bloqueados. Estado fora do React, como o hubby-store.
import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { Easing, makeMutable, withSequence, withTiming } from "react-native-reanimated";
import {
  doneHaptic,
  holdHaptic,
  powerOnHaptic,
  purrHaptic,
  selectHaptic,
  sighHaptic,
  superHaptic,
  swipeHaptic,
  tickHaptic,
  waveHaptic,
  wordHaptic,
} from "../../../modules/touch-haptics";
import type { Mood } from "./components/hubby-face";
import { emitEffect, shiver } from "./effects";
import {
  faceKickRot,
  faceKickScale,
  faceKickX,
  faceKickY,
  faceLookX,
  faceLookY,
  petCharge,
} from "./layout";

const KEY = "hubby.onboarded";

/** acordando: olhos abrindo · ola: cumprimento · gestos: explicação + flash + demonstração. */
export type OnboardingPhase = "acordando" | "ola" | "gestos";

/** Frase que o Hubby diz em cada fase (no lugar da caixa de texto). */
export const ONBOARDING_LINES: Record<OnboardingPhase, string[]> = {
  acordando: [],
  ola: ["Que", "bom", "te", "ver", "por", "aqui!"],
  gestos: ["Use", "gestos", "pra", "controlar", "o", "HUB"],
};

export type OnboardingState = {
  phase: OnboardingPhase;
  /** Quantas palavras da frase já apareceram. */
  words: number;
  mood: Mood;
};

let state: OnboardingState | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<OnboardingState> | null) {
  state = next === null ? null : ({ ...(state ?? { phase: "acordando", words: 0, mood: "dormindo" }), ...next });
  listeners.forEach((l) => l());
}

/** Estado atual, ou `null` fora do onboarding. */
export function useOnboarding() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const isOnboarding = () => state !== null;

// Valores lidos na thread de UI pelo touchpad do onboarding.

/** Flash da grade do meio pras bordas (0 → 1). */
export const flashProgress = makeMutable(0);
/** Dedo de mentira: deslocamento do centro do touchpad (pt). */
export const fingerX = makeMutable(0);
export const fingerY = makeMutable(0);
/** 0 = longe da tela, 1 = encostado. */
export const fingerDown = makeMutable(0);
/** Apertando (afunda um pouco), de 0 a 1. */
export const fingerPress = makeMutable(0);
/** Segurando: anel que enche até o "hold" (0 → 1). */
export const fingerHold = makeMutable(0);

/**
 * Ritmo de fala: quanto uma palavra "dura" antes da próxima. Palavras longas
 * demoram um pouco mais, sem pausas: a próxima entra enquanto a anterior
 * ainda está aparecendo, pra frase correr contínua.
 */
function wordMs(word: string) {
  return 110 + 18 * word.replace(/[^\p{L}]/gu, "").length;
}
const FLASH_MS = 2200;
const SWIPE_DISTANCE = 110;
/** Igual ao HOLD_MS do touchpad: quando o haptic de segurar toca de verdade. */
const HOLD_MS = 400;
/** Olhando pro touchpad (pra baixo), em pt. */
const LOOK_DOWN = 7;
/** Quanto os olhos andam seguindo o dedo, em pt, de uma ponta à outra do swipe. */
const LOOK_RANGE = 12;

const OUT = Easing.out(Easing.cubic);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function look(x: number, y: number, duration = 260) {
  faceLookX.value = withTiming(x, { duration, easing: OUT });
  faceLookY.value = withTiming(y, { duration, easing: OUT });
}

/** Fala uma frase palavra por palavra, com uma batida em cada. */
async function say(phase: OnboardingPhase) {
  const words = ONBOARDING_LINES[phase];
  set({ phase, words: 0 });
  for (let i = 1; i <= words.length; i++) {
    if (i > 1) await sleep(wordMs(words[i - 2]));
    set({ words: i });
    wordHaptic();
    bump(1.04);
  }
  await sleep(wordMs(words[words.length - 1]));
}

/** O rosto dá uma inchada rápida e volta. */
function bump(scale: number) {
  faceKickScale.value = withSequence(
    withTiming(scale, { duration: 90, easing: OUT }),
    withTiming(1, { duration: 260, easing: OUT }),
  );
}

/** Swipe do dedo de mentira; os olhos seguem e o rosto é empurrado pro lado. */
async function swipe(dx: number, dy: number) {
  const half = SWIPE_DISTANCE / 2;
  fingerX.value = -dx * half;
  fingerY.value = -dy * half;
  look((-dx * LOOK_RANGE) / 2, LOOK_DOWN + (-dy * LOOK_RANGE) / 4, 200);
  fingerDown.value = withTiming(1, { duration: 140 });
  await sleep(320);

  const move = { duration: 320, easing: Easing.inOut(Easing.cubic) };
  fingerX.value = withTiming(dx * half, move);
  fingerY.value = withTiming(dy * half, move);
  look((dx * LOOK_RANGE) / 2, LOOK_DOWN + (dy * LOOK_RANGE) / 4, 320);
  await sleep(320);

  // Como no touchpad: o swipe vibra quando o dedo solta.
  swipeHaptic();
  fingerDown.value = withTiming(0, { duration: 200 });
  const hit = { duration: 70, easing: OUT };
  const back = { duration: 380, easing: OUT };
  if (dx) faceKickX.value = withSequence(withTiming(dx * 14, hit), withTiming(0, back));
  if (dy) faceKickY.value = withSequence(withTiming(dy * 10, hit), withTiming(0, back));
  await sleep(560);
}

/** Toque: o rosto afunda com o dedo e pula de volta ao soltar. */
async function tap() {
  fingerX.value = 0;
  fingerY.value = 0;
  look(0, LOOK_DOWN);
  fingerDown.value = withTiming(1, { duration: 120 });
  fingerPress.value = withTiming(1, { duration: 120 });
  faceKickScale.value = withTiming(0.82, { duration: 120, easing: OUT });
  await sleep(180);
  selectHaptic();
  fingerPress.value = withTiming(0, { duration: 160 });
  fingerDown.value = withTiming(0, { duration: 220 });
  faceKickScale.value = withSequence(
    withTiming(1.15, { duration: 110, easing: OUT }),
    withTiming(1, { duration: 300, easing: OUT }),
  );
  await sleep(700);
}

/** Segurar: o rosto incha e treme enquanto carrega e estoura no hold. */
async function hold() {
  fingerX.value = 0;
  fingerY.value = 0;
  fingerDown.value = withTiming(1, { duration: 120 });
  fingerPress.value = withTiming(1, { duration: 120 });
  fingerHold.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear });
  petCharge.value = withTiming(0.7, { duration: HOLD_MS, easing: Easing.in(Easing.quad) });
  for (let t = 0; t < HOLD_MS; t += 80) {
    shiver(t / HOLD_MS);
    await sleep(80);
  }
  holdHaptic();
  petCharge.value = withTiming(0, { duration: 320, easing: OUT });
  set({ mood: "contente" });
  emitEffect("confete", 0, 0.8);
  await sleep(900);
  fingerPress.value = withTiming(0, { duration: 180 });
  fingerDown.value = withTiming(0, { duration: 240 });
  fingerHold.value = withTiming(0, { duration: 240 });
  await sleep(500);
}

/**
 * Acordando, bem dramático: surge do escuro dormindo e respirando, dá uma
 * tremida ("hm?"), volta a dormir… e acorda num susto: o motor ronca, o rosto
 * treme cada vez mais, estoura arregalado e chacoalha, e olha em volta.
 */
async function wakeUp() {
  set({ phase: "acordando", words: 0, mood: "dormindo" });
  // Surge pequeno do escuro.
  faceKickScale.value = 0.5;
  faceKickScale.value = withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) });
  await sleep(900);

  // Respira fundo duas vezes (incha devagar e solta), com um suspiro em cada.
  for (let i = 0; i < 2; i++) {
    purrHaptic();
    faceKickScale.value = withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.sin) });
    faceKickY.value = withTiming(-3, { duration: 900, easing: Easing.inOut(Easing.sin) });
    await sleep(900);
    sighHaptic();
    faceKickScale.value = withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.sin) });
    faceKickY.value = withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.sin) });
    await sleep(1100);
  }

  // "Hm?": um olho meio abre, torto… e volta a dormir.
  tickHaptic();
  set({ mood: "confuso" });
  await sleep(550);
  set({ mood: "dormindo" });
  await sleep(900);

  // O motor liga: o rosto treme cada vez mais forte até o estouro (o POWER_ON
  // estoura em 0,3 s; as tremidas acompanham o ronco).
  powerOnHaptic();
  for (let t = 0; t < 300; t += 40) {
    shiver(t / 300);
    await sleep(40);
  }

  // BOOM: arregala, pula e cresce de uma vez, e chacoalha até parar.
  set({ mood: "ouvindo" });
  emitEffect("impacto", -1);
  emitEffect("impacto", 1);
  faceKickScale.value = withSequence(
    withTiming(1.6, { duration: 90, easing: OUT }),
    withTiming(1, { duration: 700, easing: Easing.out(Easing.back(2.5)) }),
  );
  faceKickY.value = withSequence(
    withTiming(-22, { duration: 90, easing: OUT }),
    withTiming(0, { duration: 600, easing: Easing.out(Easing.bounce) }),
  );
  const shake = [16, -14, 11, -8, 5, -2, 0];
  faceKickX.value = withSequence(...shake.map((x) => withTiming(x, { duration: 70 })));
  faceKickRot.value = withSequence(...shake.map((x) => withTiming(x * 0.7, { duration: 70 })));
  await sleep(900);

  // Olha em volta, assustado: esquerda… direita… e pra você.
  for (const x of [-12, 12, 0]) {
    look(x, 0, 180);
    tickHaptic();
    await sleep(x === 0 ? 450 : 600);
  }
}

let running = false;

/**
 * Roda o onboarding se ainda não rodou neste aparelho (`force` roda de novo).
 * Termina sozinho e guarda que já foi visto.
 */
export async function startOnboarding(options?: { force?: boolean }) {
  if (running) return;
  if (!options?.force && Storage.getItemSync(KEY)) return;
  running = true;
  try {
    await wakeUp();

    // Olá: pula de alegria, confete, e fala.
    set({ mood: "feliz" });
    emitEffect("feliz");
    emitEffect("confete", 0, 0.5);
    doneHaptic();
    await sleep(400);
    await say("ola");
    await sleep(1500);

    set({ mood: "neutro" });
    await say("gestos");
    await sleep(800);

    // Olha pro touchpad e solta a onda.
    look(0, LOOK_DOWN, 400);
    set({ mood: "ouvindo" });
    await sleep(500);
    waveHaptic();
    bump(1.2);
    flashProgress.value = 0;
    flashProgress.value = withTiming(1, { duration: FLASH_MS, easing: Easing.out(Easing.quad) });
    await sleep(FLASH_MS + 200);
    flashProgress.value = 0;

    set({ mood: "neutro" });
    await swipe(-1, 0); // ←
    await swipe(1, 0); // →
    await swipe(0, -1); // ↑
    await swipe(0, 1); // ↓
    await tap();
    await hold();

    // Fim: volta a olhar pra frente e comemora.
    look(0, 0, 400);
    set({ mood: "feliz" });
    superHaptic();
    emitEffect("superconfete");
    await sleep(1600);

    Storage.setItemSync(KEY, "1");
  } finally {
    look(0, 0);
    petCharge.value = 0;
    faceKickScale.value = 1;
    set(null);
    running = false;
  }
}
