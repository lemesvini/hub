import TouchHaptics from "./src/TouchHapticsModule";
import { beat, HOLD, SELECT, SWIPE, TICK } from "./src/patterns";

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

/** Monta um AHAP de batida; guarde o resultado e toque com `playHaptic`. */
export const beatPattern = beat;
export const playHaptic = play;
