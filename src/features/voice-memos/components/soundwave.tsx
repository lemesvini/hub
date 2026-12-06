import { colors } from "@/theme/colors";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { holdProgress, WAVE_BARS, waveLevels } from "../recorder/animated-values";

const MIN_HEIGHT = 4;
const MAX_HEIGHT = 120;

/**
 * Onda da gravação: o mais novo entra pela direita. Enquanto o touchpad é
 * segurado, as barras ficam laranja da esquerda pra direita até salvar.
 */
export function Soundwave({ dimmed, style }: { dimmed?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        {
          height: MAX_HEIGHT,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          opacity: dimmed ? 0.35 : 1,
        },
        style,
      ]}>
      {Array.from({ length: WAVE_BARS }, (_, i) => (
        <Bar key={i} index={i} />
      ))}
    </View>
  );
}

function Bar({ index }: { index: number }) {
  const animated = useAnimatedStyle(() => {
    const level = waveLevels.value[index] ?? 0;
    const filled = holdProgress.value * WAVE_BARS > index;
    return {
      height: withTiming(MIN_HEIGHT + level * (MAX_HEIGHT - MIN_HEIGHT), { duration: 90 }),
      backgroundColor: filled ? colors.laranja : "#fff",
    };
  });

  return <Animated.View style={[{ flex: 1, borderRadius: 2 }, animated]} />;
}
