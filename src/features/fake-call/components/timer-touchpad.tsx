import { useTouchGlow } from "@/components/touch-glow";
import { useRef } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import { selectHaptic, swipeHaptic, tickHaptic } from "../../../../modules/touch-haptics";
import { beginTimerScan, closeTimerPicker, confirmTimer, endTimerScan, timerScanBy } from "../fake-call-store";

// Mesmos limites do swipe do Touchpad do deck.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

/**
 * Touchpad do timer. Arrastar na horizontal gira a régua de minutos (vibra a
 * cada minuto e, ao soltar, assenta no mais próximo). Toque agenda ·
 * ↑ volta pro deck sem agendar.
 */
export function TimerTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  // Eixo decidido quando o arrasto ativa; null = ainda não ativou.
  const axis = useRef<"x" | "y" | null>(null);

  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onActivate: (e) => {
      axis.current = Math.abs(e.translationX) >= Math.abs(e.translationY) ? "x" : "y";
      if (axis.current === "x") beginTimerScan();
    },
    onUpdate: (e) => {
      if (axis.current === "x" && timerScanBy(e.translationX)) tickHaptic();
    },
    onDeactivate: (e) => {
      if (axis.current === "x") {
        endTimerScan(e.canceled ? 0 : e.velocityX);
        return;
      }
      if (e.canceled) return;
      if (Math.abs(e.translationY) < MIN_SWIPE_DISTANCE && Math.abs(e.velocityY) < MIN_SWIPE_VELOCITY) return;
      if (e.translationY < 0) {
        swipeHaptic();
        closeTimerPicker();
      }
    },
    onFinalize: () => {
      axis.current = null;
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (e.canceled) return;
      selectHaptic();
      confirmTimer();
    },
  });

  // Mexeu o dedo → arrasto; soltou parado → toque.
  const actions = useCompetingGestures(pan, tap);
  const { gesture: glowGesture, glow } = useTouchGlow();
  const gesture = useSimultaneousGestures(glowGesture, actions);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ overflow: "hidden" }, style]}>{glow}</View>
    </GestureDetector>
  );
}
