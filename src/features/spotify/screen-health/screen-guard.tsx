import { Text } from "@/components/text";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, AppState, Pressable, StyleSheet, View, type LayoutRectangle } from "react-native";
import { useScreenHealth } from "./settings";

const TAG = "spotify-player";
const MIN = 60_000;
/** Deslocamento máximo do pixel shift, pra cada lado. */
const SHIFT_PX = 4;
const SHIFT_EVERY = MIN;
const DIM_OPACITY = 0.75;

type Phase = "awake" | "dim" | "rest";

/**
 * Envolve o player: segura a tela ligada e protege contra burn-in conforme
 * a Saúde da tela (ver settings.ts). Qualquer toque acorda; o toque que
 * acorda não chega nos botões de baixo.
 */
export function ScreenGuard({ children }: { children: ReactNode }) {
  const health = useScreenHealth();
  const lastTouch = useRef(0);
  const [phase, setPhase] = useState<Phase>("awake");
  const [released, setReleased] = useState(false);

  const wake = useCallback(() => {
    lastTouch.current = Date.now();
    setPhase("awake");
    setReleased(false);
  }, []);

  // Voltou pro app (ex.: depois do bloqueio): conta como toque.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && wake());
    return () => sub.remove();
  }, [wake]);

  // Ao abrir (ou mudar a configuração) a contagem recomeça.
  useEffect(() => {
    lastTouch.current = Date.now();
    const check = () => {
      const idle = (Date.now() - lastTouch.current) / MIN;
      const past = (m: number | null) => m != null && idle >= m;
      setPhase(past(health.restAfter) ? "rest" : past(health.dimAfter) ? "dim" : "awake");
      setReleased(past(health.sleepAfter));
    };
    const t = setInterval(check, 5_000);
    return () => clearInterval(t);
  }, [health]);

  useEffect(() => {
    if (!health.keepAwake || released) return;
    void activateKeepAwakeAsync(TAG);
    return () => void deactivateKeepAwake(TAG);
  }, [health.keepAwake, released]);

  const shift = usePixelShift(health.pixelShift);
  const dim = useFade(phase === "dim" ? DIM_OPACITY : 0);

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }} onTouchStart={wake}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: shift.x }, { translateY: shift.y }] }}>
        {children}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: dim }]}
      />
      {phase !== "awake" && (
        // Só engole o toque que acorda.
        <Pressable accessibilityLabel="Acordar tela" style={StyleSheet.absoluteFill}>
          {phase === "rest" && <RestClock />}
        </Pressable>
      )}
    </View>
  );
}

function usePixelShift(enabled: boolean) {
  const [pos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  useEffect(() => {
    const move = (x: number, y: number) =>
      Animated.timing(pos, { toValue: { x, y }, duration: 2_000, useNativeDriver: true }).start();
    if (!enabled) {
      move(0, 0);
      return;
    }
    const rand = () => Math.round((Math.random() * 2 - 1) * SHIFT_PX);
    const t = setInterval(() => move(rand(), rand()), SHIFT_EVERY);
    return () => clearInterval(t);
  }, [enabled, pos]);
  return pos;
}

function useFade(to: number) {
  const [value] = useState(() => new Animated.Value(to));
  useEffect(() => {
    Animated.timing(value, { toValue: to, duration: 1_000, useNativeDriver: true }).start();
  }, [to, value]);
  return value;
}

/** Tela preta (pixel apagado no OLED) com um relógio pequeno que muda de lugar. */
function RestClock() {
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [spot, setSpot] = useState({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 10_000);
    const move = setInterval(() => setSpot({ x: 0.1 + Math.random() * 0.8, y: 0.15 + Math.random() * 0.7 }), 30_000);
    return () => {
      clearInterval(tick);
      clearInterval(move);
    };
  }, []);

  const time = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }]} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {box && (
        <Text
          style={{
            position: "absolute",
            left: spot.x * box.width - 40,
            top: spot.y * box.height - 12,
            width: 80,
            textAlign: "center",
            color: "#3a3a3a",
            fontSize: 18,
          }}>
          {time}
        </Text>
      )}
    </View>
  );
}
