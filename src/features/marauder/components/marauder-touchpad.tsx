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
import { goBack, moveCursor, selectCurrent } from "../menu/menu";

// Mesmos limites do swipe do Touchpad do deck.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;
// Quanto o dedo anda para a seleção mudar de linha.
const STEP_PX = 26;

/**
 * Touchpad do menu do Marauder. Arrastar na vertical move a seleção junto com
 * o dedo (vibra a cada linha) · toque escolhe · ← ou → volta; no primeiro
 * menu, fecha.
 */
export function MarauderTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  // Eixo decidido quando o arrasto ativa; null = ainda não ativou.
  const axis = useRef<"x" | "y" | null>(null);
  // Posição do dedo que corresponde a "nenhuma linha andada".
  const originY = useRef(0);
  // Linhas já andadas neste arrasto (negativo = pra cima).
  const steps = useRef(0);

  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onActivate: (e) => {
      axis.current = Math.abs(e.translationX) >= Math.abs(e.translationY) ? "x" : "y";
      originY.current = e.translationY;
      steps.current = 0;
    },
    onUpdate: (e) => {
      if (axis.current !== "y") return;
      const target = Math.trunc((e.translationY - originY.current) / STEP_PX);
      while (steps.current !== target) {
        const step = target > steps.current ? 1 : -1;
        if (!moveCursor(step)) {
          // Chegou na ponta: a origem acompanha o dedo, pra voltar reagir na hora.
          originY.current = e.translationY - steps.current * STEP_PX;
          break;
        }
        steps.current += step;
        tickHaptic();
      }
    },
    onDeactivate: (e) => {
      if (e.canceled || axis.current !== "x") return;
      if (Math.abs(e.translationX) < MIN_SWIPE_DISTANCE && Math.abs(e.velocityX) < MIN_SWIPE_VELOCITY) return;
      swipeHaptic();
      goBack();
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
      selectCurrent();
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
