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

// Scroll rápido: segura parado por HOLD_MS e arrasta pro lado. Funciona como
// segurar uma tecla: o primeiro item troca na hora, espera REPEAT_DELAY_MS e
// aí repete. Quanto mais longe do ponto onde ativou, menor o intervalo.
const HOLD_MS = 400;
const DEAD_ZONE = 12; // até aqui, parado
const REPEAT_DELAY_MS = 350; // pausa depois do primeiro item, pra dar pra parar em um
const RAMP = 90; // distância (além da zona morta) até a velocidade máxima
const SLOWEST_MS = 200;
const FASTEST_MS = 40;

function stepInterval(offset: number) {
  const t = Math.min((Math.abs(offset) - DEAD_ZONE) / RAMP, 1);
  // Ease-in: perto do centro fica devagar e controlável; acelera mais no fim.
  return SLOWEST_MS + (FASTEST_MS - SLOWEST_MS) * t * t;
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
  // Direção da sequência atual; null = parado na zona morta.
  const runDirection = useRef<ScrollDirection | null>(null);

  function clearTimer() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }

  function stopScroll() {
    active.current = false;
    runDirection.current = null;
    clearTimer();
  }

  // Anda um item e agenda o próximo. Dentro da zona morta, fica ocioso até o
  // onUpdate chamar de novo.
  function scrollTick() {
    timer.current = null;
    const offset = offsetX.current;
    if (!active.current || Math.abs(offset) < DEAD_ZONE) return;
    const direction = offset < 0 ? "left" : "right";
    const first = runDirection.current !== direction;
    runDirection.current = direction;
    const moved = onFastScrollRef.current?.(direction);
    if (moved) tickHaptic();
    timer.current = setTimeout(scrollTick, first ? REPEAT_DELAY_MS : stepInterval(offset));
  }

  // Desmontou no meio do scroll: não deixa o timer rodando.
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);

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
      const offset = e.translationX - originX.current;
      offsetX.current = offset;
      if (!active.current) return;
      if (Math.abs(offset) < DEAD_ZONE) {
        // Voltou pro centro: para e recomeça do zero na próxima saída.
        runDirection.current = null;
        clearTimer();
        return;
      }
      // Saiu da zona morta (ou virou de lado): troca na hora.
      const direction = offset < 0 ? "left" : "right";
      if (direction !== runDirection.current) {
        clearTimer();
        scrollTick();
      }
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
