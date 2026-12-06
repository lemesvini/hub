import TouchHaptics from "./src/TouchHapticsModule";
import { HOLD, SELECT, SWIPE, TICK } from "./src/patterns";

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
