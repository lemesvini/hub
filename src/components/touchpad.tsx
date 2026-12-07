import { holdHaptic, selectHaptic, swipeHaptic, tickHaptic } from "../../modules/touch-haptics";
import { useEffect, useRef, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import { useTouchGlow } from "./touch-glow";

export type SwipeDirection = "left" | "right" | "up" | "down";
export type ScrollDirection = "left" | "right";

type TouchpadProps = {
  onSwipe?: (direction: SwipeDirection) => void;
  onTap?: () => void;
  /**
   * Um passo do scroll rápido (segurar e arrastar pro lado; um passo a cada
   * STEP_PX). A direção é a do dedo: arrastar pra esquerda = "left". Retorne
   * `false` quando não andou (chegou na ponta), pra não vibrar à toa.
   */
  onFastScroll?: (direction: ScrollDirection) => boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

// Um swipe conta se andar pelo menos isso, ou se for rápido o bastante.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

// Scroll rápido: segura parado por HOLD_MS e arrasta pro lado. Funciona como
// a régua do timer: cada STEP_PX que o dedo anda é um item, e voltar o dedo
// volta os itens. Não há velocidade: parou o dedo, parou o scroll.
const HOLD_MS = 400;
const STEP_PX = 28;

export function Touchpad({ onSwipe, onTap, onFastScroll, style, children }: TouchpadProps) {
  // Lido dentro dos handlers do gesto: sempre o callback mais recente.
  const onFastScrollRef = useRef(onFastScroll);
  useEffect(() => {
    onFastScrollRef.current = onFastScroll;
  });
  // Posição do dedo que corresponde a "nenhum passo andado".
  const originX = useRef(0);
  // Passos já aplicados desde que o scroll ativou (negativo = pra esquerda).
  const steps = useRef(0);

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

  // Só ativa se o dedo ficar parado (até ~10pt) por HOLD_MS; se mexer antes,
  // o pan normal ganha. Soltar antes disso ainda é tap.
  const fastScroll = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    runOnJS: true,
    enabled: !!onFastScroll,
    onActivate: (e) => {
      originX.current = e.translationX;
      steps.current = 0;
      holdHaptic();
    },
    onUpdate: (e) => {
      const target = Math.trunc((e.translationX - originX.current) / STEP_PX);
      while (steps.current !== target) {
        const right = target > steps.current;
        if (!onFastScrollRef.current?.(right ? "right" : "left")) {
          // Chegou na ponta: a origem acompanha o dedo, pra voltar reagir na hora.
          originX.current = e.translationX - steps.current * STEP_PX;
          break;
        }
        steps.current += right ? 1 : -1;
        tickHaptic();
      }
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

  // O primeiro que ativar vence: mexeu o dedo -> pan; soltou parado -> tap;
  // segurou parado HOLD_MS -> scroll rápido.
  const actions = useCompetingGestures(pan, tap, fastScroll);
  const { gesture: glowGesture, glow } = useTouchGlow();
  const gesture = useSimultaneousGestures(glowGesture, actions);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ overflow: "hidden" }, style]}>
        {glow}
        {children}
      </View>
    </GestureDetector>
  );
}
