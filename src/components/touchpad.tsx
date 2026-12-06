import { selectHaptic, swipeHaptic } from "../../modules/touch-haptics";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";

export type SwipeDirection = "left" | "right" | "up" | "down";

type TouchpadProps = {
  onSwipe?: (direction: SwipeDirection) => void;
  onTap?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

// Um swipe conta se andar pelo menos isso, ou se for rápido o bastante.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

export function Touchpad({ onSwipe, onTap, style, children }: TouchpadProps) {
  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onDeactivate: (e) => {
      if (e.canceled) return;
      const horizontal = Math.abs(e.translationX) > Math.abs(e.translationY);
      const distance = horizontal ? e.translationX : e.translationY;
      const velocity = horizontal ? e.velocityX : e.velocityY;
      if (
        Math.abs(distance) < MIN_SWIPE_DISTANCE &&
        Math.abs(velocity) < MIN_SWIPE_VELOCITY
      ) {
        return;
      }
      swipeHaptic();
      if (horizontal) onSwipe?.(distance > 0 ? "right" : "left");
      else onSwipe?.(distance > 0 ? "down" : "up");
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (e.canceled) return;
      selectHaptic();
      onTap?.();
    },
  });

  // O primeiro que ativar vence: mexeu o dedo -> pan; soltou parado -> tap.
  const gesture = useCompetingGestures(pan, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}
