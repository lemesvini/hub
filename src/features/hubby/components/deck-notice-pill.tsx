import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { NOTICE_HOLD_MS, type DeckNotice } from "../deck-notice";

const HEIGHT = 60;
const WIDTH = 250;
const IMAGE = 40;
// Centraliza a imagem na bolinha, e dá o mesmo respiro com a pílula aberta.
const PADDING = (HEIGHT - IMAGE) / 2;

// Entra como uma bolinha só com a imagem e depois abre pro lado, mostrando o
// texto; sai ao contrário (cabe em NOTICE_LEAVE_MS).
const POP_SPRING = { damping: 12, stiffness: 220, mass: 0.8 };
const OPEN_SPRING = { damping: 18, stiffness: 180, mass: 0.8 };
const OPEN_DELAY_MS = 380;
const TEXT_DELAY_MS = 520;

export function DeckNoticePill({ notice }: { notice: DeckNotice }) {
  const pop = useSharedValue(0);
  const open = useSharedValue(0);
  const text = useSharedValue(0);

  useEffect(() => {
    pop.set(withSpring(1, POP_SPRING));
    open.set(withDelay(OPEN_DELAY_MS, withSpring(1, OPEN_SPRING)));
    text.set(withDelay(TEXT_DELAY_MS, withTiming(1, { duration: 220 })));

    const leave = setTimeout(() => {
      text.set(withTiming(0, { duration: 120 }));
      open.set(withDelay(80, withTiming(0, { duration: 240 })));
      pop.set(withDelay(320, withTiming(0, { duration: 220 })));
    }, NOTICE_HOLD_MS);
    return () => clearTimeout(leave);
  }, [open, pop, text]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 2),
    width: interpolate(open.value, [0, 1], [HEIGHT, WIDTH]),
    transform: [{ scale: pop.value }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: [{ translateX: (1 - text.value) * -8 }],
  }));

  return (
    <View style={{ position: "absolute", left: 0, right: 0, alignItems: "center" }}>
      <Animated.View
        style={[
          { height: HEIGHT, borderRadius: HEIGHT / 2, overflow: "hidden", backgroundColor: "#1C1C1E" },
          pillStyle,
        ]}>
        {/* Largura fixa: o conteúdo não se espreme enquanto a pílula abre. */}
        <View style={{ width: WIDTH, height: HEIGHT, flexDirection: "row", alignItems: "center" }}>
          <Image source={notice.image} style={{ width: IMAGE, height: IMAGE, marginLeft: PADDING }} contentFit="contain" />
          <Animated.View style={[{ flex: 1, gap: 2, paddingLeft: PADDING, paddingRight: 20 }, textStyle]}>
            <Text numberOfLines={1} style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>
              {notice.title}
            </Text>
            <Text numberOfLines={1} style={{ color: colors.verde, fontSize: 10, fontWeight: "500" }}>
              {notice.text}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}
