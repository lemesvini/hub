// Carinho e socos no Hubby: no touchpad com ele aberto e na tela do deck no
// item dele. Só reações (rosto, partículas e haptics): não mexem em pedido,
// atividade nem microfone. Estado fora do React, como o hubby-store.
import { useSyncExternalStore } from "react";
import { Easing, withTiming } from "react-native-reanimated";
import {
  chargeHaptic,
  knockoutHaptic,
  punchHaptic,
  punchHardHaptic,
  purrHaptic,
  sighHaptic,
  superHaptic,
} from "../../../modules/touch-haptics";
import { emitEffect, kick, shiver } from "./effects";
import { petCharge, petLean } from "./layout";

/** Humor passageiro que se sobrepõe ao do Hubby enquanto dura. */
export type Reaction = "ai" | "bravo" | "tonto" | "carinho" | "contente";

let reaction: Reaction | null = null;
const listeners = new Set<() => void>();
let clearTimer: ReturnType<typeof setTimeout> | null = null;

function setReaction(next: Reaction | null, ms?: number) {
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = ms ? setTimeout(() => setReaction(null), ms) : null;
  if (next === reaction) return;
  reaction = next;
  listeners.forEach((l) => l());
}

export function useReaction() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => reaction,
  );
}

/** Hubby fechou: esquece a reação e solta o rosto. */
export function resetReaction() {
  combo = 0;
  petting = false;
  stopCharging();
  petLean.value = 0;
  setReaction(null);
}

// ── Socos (toques seguidos) ──────────────────────────────

/** Toques com menos que isso entre um e outro contam como sequência. */
const COMBO_MS = 700;
/** A partir de quantos seguidos ele fica bravo / tonto. */
const ANGRY_AT = 3;
const KO_AT = 7;

let combo = 0;
let lastPunch = 0;

/** Um toque no touchpad. `side`: −1 se o dedo está à esquerda, 1 à direita. */
export function punch(side: number) {
  const now = Date.now();
  combo = now - lastPunch < COMBO_MS ? combo + 1 : 1;
  lastPunch = now;
  petting = false;
  stopCharging();

  // Leva o golpe: tranco pro lado oposto ao do dedo, com estouro no lado do golpe.
  const hard = combo >= ANGRY_AT;
  kick(side, hard);
  emitEffect("impacto", side);

  if (combo === KO_AT) {
    knockoutHaptic();
    emitEffect("estrelas");
    setReaction("tonto", 2600);
  } else if (reaction === "tonto") {
    // Já tonto: apanha mais leve e fica tonto por mais tempo.
    punchHaptic();
    emitEffect("estrelas");
    setReaction("tonto", 2600);
  } else if (hard) {
    punchHardHaptic();
    emitEffect("raiva");
    setReaction("bravo", 1600);
  } else {
    punchHaptic();
    setReaction("ai", 900);
  }
}

// ── Toque na tela do deck (item do Hubby) ────────────────

/** Um toque só abre o Hubby, mas espera isso pra ver se vem outro (soco). */
const OPEN_WAIT_MS = 250;
let openTimer: ReturnType<typeof setTimeout> | null = null;
let firstTapAt = 0;

/** Toque nos olhos do item do deck: abre o Hubby, ou soca se vierem vários. */
export function deckTap(side: number, open: () => void) {
  const now = Date.now();
  if (now - lastPunch < COMBO_MS) {
    punch(side); // já está apanhando: segue a sequência
    return;
  }
  if (openTimer) {
    // Segundo toque rápido: não abre, é soco (e o primeiro conta na sequência).
    clearTimeout(openTimer);
    openTimer = null;
    combo = 1;
    lastPunch = firstTapAt;
    punch(side);
    return;
  }
  firstTapAt = now;
  openTimer = setTimeout(() => {
    openTimer = null;
    open();
  }, OPEN_WAIT_MS);
}

// ── Carinho (passar o dedo devagar, indo e voltando) ─────

/** Mais rápido que isso (pt/s) é arrasto, não carinho. */
const PET_MAX_SPEED = 1100;
/** Passadas mínimas (idas/voltas) pra contar como carinho. */
const PET_MIN_TRAVEL = 50;
/** Não ronrona mais de uma vez nesse intervalo. */
const PURR_GAP_MS = 260;

let petting = false;
let lastDir = 0;
let travel = 0;
let lastX = 0;
let lastPurr = 0;

// ── Carregando: carinho seguido enche uma barra invisível em CHARGE_MS ──
// O rosto cresce e treme, as batidinhas aceleram e ficam mais fortes, os
// confetes aumentam; cheio = super (estouro de confete + haptic grande).

const CHARGE_MS = 3000;
/** Passada mais recente que isso mantém carregando; sem passadas, descarrega. */
const STROKE_FRESH_MS = 700;
const CHARGE_STEP_MS = 60;

let charge = 0;
let lastStroke = 0;
let lastStep = 0;
let lastTick = 0;
let chargeTimer: ReturnType<typeof setInterval> | null = null;

function startCharging() {
  if (chargeTimer) return;
  lastStep = Date.now();
  chargeTimer = setInterval(chargeStep, CHARGE_STEP_MS);
}

function stopCharging() {
  if (chargeTimer) clearInterval(chargeTimer);
  chargeTimer = null;
  charge = 0;
  petCharge.value = withTiming(0, {
    duration: 260,
    easing: Easing.out(Easing.cubic),
  });
}

function chargeStep() {
  const now = Date.now();
  const dt = now - lastStep;
  lastStep = now;
  charge =
    now - lastStroke < STROKE_FRESH_MS
      ? charge + dt / CHARGE_MS
      : Math.max(0, charge - dt / 1500);
  petCharge.value = withTiming(Math.min(1, charge), {
    duration: CHARGE_STEP_MS,
  });

  // Batidinhas cada vez mais rápidas (240 → 60 ms) e fortes, com tremido.
  if (charge > 0.05 && now - lastTick > 240 - 180 * charge) {
    lastTick = now;
    chargeHaptic(charge);
    shiver(charge);
  }

  if (charge >= 1) {
    superHaptic();
    emitEffect("superconfete");
    setReaction("contente");
    charge = 0;
    petCharge.value = withTiming(0, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }
}

/** Começou um arrasto no touchpad. */
export function petStart() {
  petting = false;
  lastDir = 0;
  travel = 0;
  lastX = 0;
}

/**
 * Dedo andando. Vira carinho quando vai e volta devagar na horizontal;
 * cada virada (passada) ronrona. Devolve true se já é carinho.
 */
export function petMove(translationX: number, velocityX: number) {
  const dx = translationX - lastX;
  lastX = translationX;
  if (Math.abs(velocityX) > PET_MAX_SPEED) return petting;
  const dir = Math.sign(dx);
  if (dir === 0) return petting;

  if (dir !== lastDir) {
    // Virou: terminou uma passada. Ida e volta de verdade (não um tremido).
    if (lastDir !== 0 && travel >= PET_MIN_TRAVEL) {
      petting = true;
      const now = Date.now();
      lastStroke = now;
      startCharging();
      if (now - lastPurr > PURR_GAP_MS) {
        lastPurr = now;
        // Ronrona no começo; carregado, as batidinhas tomam conta.
        if (charge < 0.35) purrHaptic();
        emitEffect("confete", 0, Math.min(1, charge));
      }
      combo = 0; // carinho desfaz a raiva
      setReaction("carinho");
    }
    lastDir = dir;
    travel = 0;
  }
  travel += Math.abs(dx);
  if (petting)
    petLean.value = withTiming(Math.max(-1, Math.min(1, translationX / 120)), {
      duration: 90,
    });
  return petting;
}

/** Soltou o dedo. Se era carinho, suspira e fica contente um tempinho. */
export function petEnd() {
  const was = petting;
  petting = false;
  stopCharging();
  petLean.value = withTiming(0, {
    duration: 280,
    easing: Easing.out(Easing.cubic),
  });
  if (was) {
    sighHaptic();
    setReaction("contente", 1800);
  }
  return was;
}
