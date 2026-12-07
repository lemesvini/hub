import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect, useRef } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  useLongPressGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import { useTouchGlow } from "@/components/touch-glow";
import { Easing, withDelay, withTiming } from "react-native-reanimated";
import { holdHaptic, selectHaptic, tickHaptic } from "../../../../modules/touch-haptics";
import { holdProgress } from "../recorder/animated-values";
import { saveRecording, togglePause } from "../recorder/recorder-store";
import { useRecorder } from "../recorder/use-recorder";

const HOLD_MS = 1200;
// A barra só começa a encher depois disso, pra um tap rápido não piscar laranja.
const VISUAL_DELAY_MS = 200;
// Vibrações curtas enquanto segura, pra sentir que está chegando.
const TICKS_MS = [0.4, 0.65, 0.85].map((t) => t * HOLD_MS);

/**
 * Touchpad da gravação, no lugar do Touchpad normal. Só duas ações:
 * toque pausa/retoma · segurar HOLD_MS salva (a onda enche de laranja e vibra).
 */
export function RecorderTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  const { status } = useRecorder();
  const canControl = status === "recording" || status === "paused";
  const ticks = useRef<ReturnType<typeof setTimeout>[]>([]);

  function clearTicks() {
    for (const tick of ticks.current) clearTimeout(tick);
    ticks.current = [];
  }

  function startHold() {
    holdProgress.value = withDelay(
      VISUAL_DELAY_MS,
      withTiming(1, { duration: HOLD_MS - VISUAL_DELAY_MS, easing: Easing.linear }),
    );
    ticks.current = TICKS_MS.map((ms) => setTimeout(tickHaptic, ms));
  }

  function cancelHold() {
    clearTicks();
    holdProgress.value = withTiming(0, { duration: 150 });
  }

  useEffect(
    () => () => {
      clearTicks();
      holdProgress.value = 0;
    },
    [],
  );

  const tap = useTapGesture({
    runOnJS: true,
    enabled: canControl,
    onDeactivate: (e) => {
      if (e.canceled) return;
      selectHaptic();
      togglePause();
    },
  });

  const hold = useLongPressGesture({
    runOnJS: true,
    enabled: canControl,
    minDuration: HOLD_MS,
    maxDistance: 40,
    onBegin: startHold,
    onActivate: () => {
      clearTicks();
      holdHaptic();
      void saveRecording();
    },
    onFinalize: cancelHold,
  });

  // Soltou rápido → tap; segurou HOLD_MS → salvar. Entre os dois, não faz nada.
  const actions = useCompetingGestures(tap, hold);
  const { gesture: glowGesture, glow } = useTouchGlow();
  const gesture = useSimultaneousGestures(glowGesture, actions);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}>
        {glow}
        {canControl && (
          <View style={{ alignItems: "center", gap: 6 }}>
            <Text style={{ color: colors.tinta2, fontSize: 13 }}>
              toque para {status === "paused" ? "continuar" : "pausar"}
            </Text>
            <Text style={{ color: colors.tinta2, fontSize: 13 }}>segure para salvar</Text>
          </View>
        )}
      </View>
    </GestureDetector>
  );
}
