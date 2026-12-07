import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { memo, useEffect, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { CREDITS, LICENSE_NOTE } from "../content";
import { startHaptics, stopHaptics } from "../haptic-player";

const RADIUS = 50;
// Velocidade (pt/s) e margem lateral.
const SPEED = 45;
const SIDE = 18;
// Vão entre o fim dos créditos e o começo da repetição.
const LOOP_GAP = 120;
// Degradê em cima e embaixo, pro texto entrar e sair suave.
const FADE = 70;
const FADE_BANDS = 14;

/**
 * Créditos no lugar do deck: o título e o texto sobem retos em loop (cargo à
 * esquerda, nome à direita), com a "música" de haptics em loop.
 * O touchpad fecha (toque ou ↑).
 */
export function CreditsPanel({ style }: { style?: StyleProp<ViewStyle> }) {
  const [areaHeight, setAreaHeight] = useState(0);
  const [creditsHeight, setCreditsHeight] = useState(0);
  const crawl = useSharedValue(10000);

  useEffect(() => {
    startHaptics();
    return stopHaptics;
  }, []);

  // Entra por baixo uma vez; depois rola um período (créditos + vão) e volta
  // ao zero. Como há cópias empilhadas, a volta é idêntica e não aparece.
  const period = creditsHeight + LOOP_GAP;
  const copies = period > 0 ? 1 + Math.ceil(areaHeight / period) : 1;

  useEffect(() => {
    if (!areaHeight || !creditsHeight) return;
    const ms = (distance: number) => (distance / SPEED) * 1000;
    crawl.set(areaHeight);
    crawl.set(
      withSequence(
        withTiming(0, { duration: ms(areaHeight), easing: Easing.linear }),
        withRepeat(withTiming(-period, { duration: ms(period), easing: Easing.linear }), -1),
      ),
    );
  }, [areaHeight, creditsHeight, period, crawl]);

  const crawlStyle = useAnimatedStyle(() => ({ transform: [{ translateY: crawl.value }] }));

  return (
    <View style={[{ backgroundColor: "#000", borderRadius: RADIUS, overflow: "hidden" }, style]}>
      <View
        pointerEvents="none"
        style={{ position: "absolute", inset: 0 }}
        onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
        <Animated.View style={[{ position: "absolute", top: 0, left: SIDE, right: SIDE, gap: LOOP_GAP }, crawlStyle]}>
          {Array.from({ length: copies }, (_, i) => (
            <View key={i} onLayout={i === 0 ? (e) => setCreditsHeight(e.nativeEvent.layout.height) : undefined}>
              <Credits />
            </View>
          ))}
        </Animated.View>
        <Fade edge="top" />
        <Fade edge="bottom" />
      </View>
    </View>
  );
}

// O texto inteiro, montado uma vez: só o translateY do pai anima.
const Credits = memo(function Credits() {
  return (
    <View>
      <Text style={styles.title}>Créditos</Text>
      {CREDITS.map(({ role, name, note }) => (
        <View key={role} style={styles.row}>
          <View style={styles.left}>
            <Text style={styles.role}>{role}</Text>
            {note && <Text style={styles.note}>{note}</Text>}
          </View>
          <Text style={styles.name}>{name}</Text>
        </View>
      ))}
      <Text style={styles.license}>{LICENSE_NOTE}</Text>
    </View>
  );
});

function Fade({ edge }: { edge: "top" | "bottom" }) {
  const band = FADE / FADE_BANDS;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, height: FADE, [edge]: 0 }}>
      {Array.from({ length: FADE_BANDS }, (_, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            [edge]: i * band,
            height: band + 0.5,
            backgroundColor: "#000",
            opacity: 1 - i / FADE_BANDS,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: "#fff", fontSize: 13, letterSpacing: 3, textTransform: "uppercase", textAlign: "center", fontWeight: "700", marginBottom: 32 },
  row: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 26 },
  left: { flex: 1, gap: 3 },
  role: { color: colors.tinta3, fontSize: 14, lineHeight: 19 },
  note: { color: colors.tinta2, fontSize: 10 },
  name: { color: "#fff", fontSize: 14, lineHeight: 19, fontWeight: "600", textAlign: "right", flexShrink: 0, maxWidth: "50%" },
  license: { color: colors.tinta2, fontSize: 10, lineHeight: 15, marginTop: 12 },
});
