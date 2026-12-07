import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

// Logo HUB versão anos 80/90: cada letra na sua cor, extrusão 3D em degraus,
// listras "pôr do sol" cortando a parte de baixo e um brilho no "ding".

const LETTERS = [
  { char: "H", color: colors.laranja, depth: "#7A2A0E" },
  { char: "U", color: colors.ceu, depth: "#2F5C86" },
  { char: "B", color: colors.verde, depth: "#0A4F28" },
];

const SIZE = 64;
// Degraus da extrusão (pra baixo e pra direita, 1pt cada).
const DEPTH = 6;
// Listras pretas na metade de baixo: posição (fração da altura da linha) e espessura,
// mais grossas quanto mais embaixo, como os logos de fita VHS.
const STRIPES = [
  { at: 0.56, h: 2 },
  { at: 0.64, h: 3 },
  { at: 0.73, h: 4 },
  { at: 0.83, h: 5 },
];

function Row({ color, offset }: { color?: string; offset: number }) {
  return (
    <View style={{ position: offset ? "absolute" : "relative", left: offset, top: offset, flexDirection: "row" }}>
      {LETTERS.map((l) => (
        <Text
          key={l.char}
          style={{ color: color ?? l.color, fontSize: SIZE, lineHeight: SIZE * 1.1, fontWeight: "700", letterSpacing: -2 }}>
          {l.char}
        </Text>
      ))}
    </View>
  );
}

function DepthRow({ offset }: { offset: number }) {
  return (
    <View style={{ position: "absolute", left: offset, top: offset, flexDirection: "row" }}>
      {LETTERS.map((l) => (
        <Text key={l.char} style={{ color: l.depth, fontSize: SIZE, lineHeight: SIZE * 1.1, fontWeight: "700", letterSpacing: -2 }}>
          {l.char}
        </Text>
      ))}
    </View>
  );
}

/** `shine` muda (incrementa) a cada "ding": as letras piscam brancas. */
export function HubLogo({ shine }: { shine: number }) {
  const flash = useSharedValue(0);
  useEffect(() => {
    if (shine) flash.set(withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 380 })));
  }, [shine, flash]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  const rowHeight = SIZE * 1.1;

  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ paddingRight: DEPTH, paddingBottom: DEPTH }}>
        {Array.from({ length: DEPTH }, (_, i) => (
          <DepthRow key={i} offset={DEPTH - i} />
        ))}
        <Row offset={0} />
        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, flashStyle]}>
          <Row color="#FFFFFF" offset={0} />
        </Animated.View>
        {STRIPES.map((s) => (
          <View
            key={s.at}
            style={{ position: "absolute", left: -2, right: -2, top: rowHeight * s.at, height: s.h, backgroundColor: "#000" }}
          />
        ))}
      </View>
    </View>
  );
}
