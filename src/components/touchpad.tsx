import { holdHaptic, selectHaptic, swipeHaptic, tickHaptic } from "../../modules/touch-haptics";
import { useEffect, useRef, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";

export type SwipeDirection = "left" | "right" | "up" | "down";
export type ScrollDirection = "left" | "right";

type TouchpadProps = {
  onSwipe?: (direction: SwipeDirection) => void;
  onTap?: () => void;
  /**
   * Um passo do scroll rápido (segurar e arrastar pro lado). A direção
   * segue a do swipe: arrastar pra esquerda = "left". Retorne `false` quando
   * não andou (chegou na ponta), pra não vibrar à toa.
   */
  onFastScroll?: (direction: ScrollDirection) => boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

// Um swipe conta se andar pelo menos isso, ou se for rápido o bastante.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;

// Scroll rápido: segura parado por HOLD_MS e arrasta pro lado. Quanto mais
// longe do ponto onde ativou, menor o intervalo entre um item e outro.
const HOLD_MS = 400;
const DEAD_ZONE = 8; // até aqui, parado
const RAMP = 60; // distância (além da zona morta) até a velocidade máxima
const SLOWEST_MS = 120;
const FASTEST_MS = 30;

function stepInterval(offset: number) {
  const t = Math.min((Math.abs(offset) - DEAD_ZONE) / RAMP, 1);
  return SLOWEST_MS + (FASTEST_MS - SLOWEST_MS) * t;
}

export function Touchpad({ onSwipe, onTap, onFastScroll, style, children }: TouchpadProps) {
  // O loop do scroll roda fora do ciclo do React: lê sempre o callback e o
  // deslocamento mais recentes.
  const onFastScrollRef = useRef(onFastScroll);
  onFastScrollRef.current = onFastScroll;
  // Deslocamento medido a partir de onde o scroll ativou (não de onde o dedo
  // encostou), pra a zona morta não comer o que o dedo já andou no hold.
  const originX = useRef(0);
  const offsetX = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);

  function stopScroll() {
    active.current = false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }

  // Anda um item e agenda o próximo. Dentro da zona morta, fica ocioso até o
  // onUpdate chamar de novo.
  function scrollTick() {
    timer.current = null;
    const offset = offsetX.current;
    if (!active.current || Math.abs(offset) < DEAD_ZONE) return;
    const moved = onFastScrollRef.current?.(offset < 0 ? "left" : "right");
    if (moved) tickHaptic();
    timer.current = setTimeout(scrollTick, stepInterval(offset));
  }

  useEffect(() => stopScroll, []);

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
      offsetX.current = 0;
      active.current = true;
      holdHaptic();
    },
    onUpdate: (e) => {
      offsetX.current = e.translationX - originX.current;
      // Saiu da zona morta e não tem passo agendado: troca na hora.
      if (active.current && !timer.current) scrollTick();
    },
    onFinalize: stopScroll,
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
  const gesture = useCompetingGestures(pan, tap, fastScroll);

  return (
    <GestureDetector gesture={gesture}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}
