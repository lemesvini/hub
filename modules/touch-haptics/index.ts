import TouchHaptics from "./src/TouchHapticsModule";
import { SELECT, SWIPE } from "./src/patterns";

function play(ahap: string) {
  try {
    TouchHaptics.play(ahap);
  } catch (error) {
    console.warn("[touch-haptics]", error);
  }
}

export const selectHaptic = () => play(SELECT);
export const swipeHaptic = () => play(SWIPE);
