import { router } from "expo-router";
import { useRef } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import { useTouchGlow } from "@/components/touch-glow";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { selectHaptic, swipeHaptic, tickHaptic } from "../../../../modules/touch-haptics";
import { beginScan, closeRadio, endScan, scanBy, togglePlay } from "../radio-store";
import { useRadio } from "../use-radio";

// Mesmos limites do swipe do Touchpad do deck.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

/**
 * Touchpad do rádio. Arrastar na horizontal gira o dial: a régua anda junto
 * com o dedo, vibra ao passar por uma estação e, ao soltar, desliza até a
 * mais próxima (swipe rápido = estação vizinha, como no deck).
 * Toque toca/pausa · ↓ abre a busca · ↑ volta pro deck tocando.
 * A dica some enquanto o dedo está no touchpad.
 */
export function RadioTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  const { status } = useRadio();
  const playing = status === "playing" || status === "tuning";
  // Eixo decidido quando o arrasto ativa; null = ainda não ativou.
  const axis = useRef<"x" | "y" | null>(null);

  const hint = useSharedValue(1);
  const hintStyle = useAnimatedStyle(() => ({ opacity: hint.value }));
  const hideHint = () => {
    hint.set(withTiming(0, { duration: 120 }));
  };
  const showHint = () => {
    hint.set(withTiming(1, { duration: 250 }));
  };

  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onBegin: hideHint,
    onActivate: (e) => {
      axis.current = Math.abs(e.translationX) >= Math.abs(e.translationY) ? "x" : "y";
      if (axis.current === "x") beginScan();
    },
    onUpdate: (e) => {
      if (axis.current === "x" && scanBy(e.translationX)) tickHaptic();
    },
    onDeactivate: (e) => {
      if (axis.current === "x") {
        endScan(e.canceled ? 0 : e.translationX, e.canceled ? 0 : e.velocityX);
        return;
      }
      if (e.canceled) return;
      if (Math.abs(e.translationY) < MIN_SWIPE_DISTANCE && Math.abs(e.velocityY) < MIN_SWIPE_VELOCITY) return;
      swipeHaptic();
      if (e.translationY < 0) closeRadio();
      else router.push("/radio");
    },
    onFinalize: () => {
      axis.current = null;
      showHint();
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    onBegin: hideHint,
    onDeactivate: (e) => {
      if (e.canceled) return;
      selectHaptic();
      togglePlay();
    },
    onFinalize: showHint,
  });

  // Mexeu o dedo → arrasto; soltou parado → toque.
  const actions = useCompetingGestures(pan, tap);
  const { gesture: glowGesture, glow } = useTouchGlow();
  const gesture = useSimultaneousGestures(glowGesture, actions);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}>
        {glow}
        <Animated.View pointerEvents="none" style={[{ alignItems: "center", gap: 6 }, hintStyle]}>
          {/* <Text style={{ color: colors.tinta2, fontSize: 13 }}>toque para {playing ? "pausar" : "ouvir"}</Text>
          <Text style={{ color: colors.tinta2, fontSize: 13 }}>← → sintonizar</Text>
          <Text style={{ color: colors.tinta2, fontSize: 13 }}>↓ estações</Text>
          <Text style={{ color: colors.tinta2, fontSize: 13 }}>↑ voltar</Text> */}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
