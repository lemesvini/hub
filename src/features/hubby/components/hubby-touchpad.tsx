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
import { swipeHaptic } from "../../../../modules/touch-haptics";
import { closeHubby } from "../hubby-store";
import { petEnd, petMove, petStart, punch } from "../reactions";

// Mesmos limites do swipe do Touchpad do deck.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

/**
 * Touchpad do Hubby. ↑ fecha (cancela se estiver ouvindo), como em todo o hub.
 * Não liga o microfone: isso é só do botão power.
 *
 * Interações (só reação, não fazem pedido):
 * - Toque = soco. Vários seguidos: ele fica bravo; muitos: fica tonto.
 * - Passar o dedo devagar indo e voltando = carinho (ronrona a cada passada).
 */
export function HubbyTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  const width = useRef(0);

  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onActivate: petStart,
    onUpdate: (e) => {
      petMove(e.translationX, e.velocityX);
    },
    onDeactivate: (e) => {
      // Carinho não fecha, mesmo terminando pra cima.
      if (petEnd() || e.canceled) return;
      const vertical = Math.abs(e.translationY) > Math.abs(e.translationX);
      if (!vertical || e.translationY >= 0) return;
      if (Math.abs(e.translationY) < MIN_SWIPE_DISTANCE && Math.abs(e.velocityY) < MIN_SWIPE_VELOCITY) return;
      swipeHaptic();
      closeHubby();
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (e.canceled) return;
      punch(e.x < width.current / 2 ? -1 : 1);
    },
  });

  // Mexeu o dedo → arrasto (carinho ou ↑); soltou parado → soco.
  const actions = useCompetingGestures(pan, tap);
  const { gesture: glowGesture, glow } = useTouchGlow();
  const gesture = useSimultaneousGestures(glowGesture, actions);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[{ overflow: "hidden" }, style]}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}>
        {glow}
      </View>
    </GestureDetector>
  );
}
