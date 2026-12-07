import { makeMutable } from "react-native-reanimated";

// Posição da régua do timer, lida direto na thread de UI pelo painel. Quem
// escreve é o touchpad (segue o dedo) e o store (depois, assenta no minuto).
// Mesmo esquema do dial do rádio.

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 60;

/** Pixels da régua por minuto. O arrasto no touchpad usa a mesma escala. */
export const PX_PER_MIN = 28;

/** Minutos sob a agulha (fracionário enquanto arrasta). */
export const timerMinutes = makeMutable(5);

export function clampMinutes(m: number) {
  "worklet";
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, m));
}
