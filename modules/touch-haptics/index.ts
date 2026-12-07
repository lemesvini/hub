import TouchHaptics from "./src/TouchHapticsModule";
import {
  beat,
  CHARGE_TICKS,
  CONFUSED,
  DONE,
  HOLD,
  KNOCKOUT,
  POWER_OFF,
  POWER_ON,
  PUNCH,
  PUNCH_HARD,
  PURR,
  SELECT,
  SIGH,
  SUPER,
  SWIPE,
  TICK,
  WAVE,
  WORD,
} from "./src/patterns";

function play(ahap: string) {
  try {
    TouchHaptics.play(ahap);
  } catch (error) {
    console.warn("[touch-haptics]", error);
  }
}

export const selectHaptic = () => play(SELECT);
export const swipeHaptic = () => play(SWIPE);
export const tickHaptic = () => play(TICK);
export const holdHaptic = () => play(HOLD);
/** Hubby: botão power ligou / desligou. */
export const powerOnHaptic = () => play(POWER_ON);
export const powerOffHaptic = () => play(POWER_OFF);
/** Hubby: entendeu e fez / não entendeu ou deu erro. */
export const doneHaptic = () => play(DONE);
export const confusedHaptic = () => play(CONFUSED);
/** Hubby no touchpad: soco, soco forte, nocaute, ronronar (carinho) e suspiro. */
export const punchHaptic = () => play(PUNCH);
export const punchHardHaptic = () => play(PUNCH_HARD);
export const knockoutHaptic = () => play(KNOCKOUT);
export const purrHaptic = () => play(PURR);
export const sighHaptic = () => play(SIGH);
/** Carinho carregando (`level` 0–1) e o super, quando carrega tudo. */
export const chargeHaptic = (level: number) =>
  play(CHARGE_TICKS[Math.round(Math.max(0, Math.min(1, level)) * (CHARGE_TICKS.length - 1))]);
export const superHaptic = () => play(SUPER);
/** Onboarding: onda do flash da grade e cada palavra que o Hubby fala. */
export const waveHaptic = () => play(WAVE);
export const wordHaptic = () => play(WORD);

/** Monta um AHAP de batida; guarde o resultado e toque com `playHaptic`. */
export const beatPattern = beat;
export const playHaptic = play;
