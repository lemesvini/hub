import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { selectHaptic } from "../../../../modules/touch-haptics";

const logo = require("../../../../assets/marauder-logo.png");

// Pixel art de 756 × 564 px: em @3x, cada pixel do desenho cai certinho na tela.
const LOGO_WIDTH = 756 / 3;
const LOGO_HEIGHT = 564 / 3;

// Mesmo boot do console dos minigames: o logo desce do topo até o meio, para e
// pisca no "ding".
const SCROLL_MS = 1100;
const HOLD_MS = 900;

/**
 * Logo do Marauder enquanto conecta. Se a placa demorar, ele espera no meio
 * com `message` embaixo; `onDone` só vem depois da animação e do `waiting`.
 */
export function MarauderBoot({
  waiting,
  message,
  onDone,
}: {
  waiting: boolean;
  message?: string;
  onDone: () => void;
}) {
  const [height, setHeight] = useState(0);
  const [settled, setSettled] = useState(false);
  const y = useSharedValue(0);
  const flash = useSharedValue(0);

  useEffect(() => {
    if (!height) return;
    y.set(withTiming(1, { duration: SCROLL_MS, easing: Easing.linear }));
    const ding = setTimeout(() => {
      selectHaptic();
      flash.set(withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 380 })));
    }, SCROLL_MS);
    const settle = setTimeout(() => setSettled(true), SCROLL_MS + HOLD_MS);
    return () => {
      clearTimeout(ding);
      clearTimeout(settle);
    };
  }, [height, y, flash]);

  useEffect(() => {
    if (settled && !waiting) onDone();
  }, [settled, waiting, onDone]);

  // Do topo (fora da tela) até o centro.
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (-(height + LOGO_HEIGHT) / 2) * (1 - y.value) }],
  }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {/* Antes de saber a altura, o logo apareceria no meio por um frame. */}
      <Animated.View style={[{ width: LOGO_WIDTH, height: LOGO_HEIGHT, opacity: height ? 1 : 0 }, logoStyle]}>
        <Logo />
        <Animated.View style={[{ position: "absolute", inset: 0 }, flashStyle]}>
          <Logo color="#fff" />
        </Animated.View>
      </Animated.View>
      {settled && waiting && (
        <Animated.View entering={FadeIn.duration(180)} style={{ position: "absolute", bottom: 32 }}>
          <Text style={{ color: colors.tinta3, fontSize: 11 }}>{message}</Text>
        </Animated.View>
      )}
    </View>
  );
}

/** O logo ou, com `color`, só a silhueta dele. */
function Logo({ color }: { color?: string }) {
  return <Image source={logo} tintColor={color} contentFit="contain" style={{ width: LOGO_WIDTH, height: LOGO_HEIGHT }} />;
}
