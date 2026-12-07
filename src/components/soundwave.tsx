import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from "react-native-reanimated";

const MIN_HEIGHT = 4;

type Props = {
  /** Volumes (0–1) das barras, do mais antigo pro mais novo (makeMutable, lido na thread de UI). */
  levels: SharedValue<number[]>;
  bars: number;
  color: string;
  /** Altura da barra no volume máximo. */
  maxHeight?: number;
  /** Progresso (0–1) que pinta as barras com `fillColor` da esquerda pra direita. */
  fill?: SharedValue<number>;
  fillColor?: string;
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Onda de áudio: o mais novo entra pela direita. Usada nos voice memos e no Hubby. */
export function Soundwave({ levels, bars, color, maxHeight = 120, fill, fillColor, dimmed, style }: Props) {
  return (
    <View style={[{ height: maxHeight, flexDirection: "row", alignItems: "center", gap: 4, opacity: dimmed ? 0.35 : 1 }, style]}>
      {Array.from({ length: bars }, (_, i) => (
        <Bar key={i} index={i} bars={bars} levels={levels} color={color} maxHeight={maxHeight} fill={fill} fillColor={fillColor} />
      ))}
    </View>
  );
}

function Bar({
  index,
  bars,
  levels,
  color,
  maxHeight,
  fill,
  fillColor,
}: Omit<Props, "dimmed" | "style"> & { index: number; maxHeight: number }) {
  const animated = useAnimatedStyle(() => {
    const level = levels.value[index] ?? 0;
    const filled = fill != null && fill.value * bars > index;
    return {
      height: withTiming(MIN_HEIGHT + level * (maxHeight - MIN_HEIGHT), { duration: 90 }),
      backgroundColor: filled && fillColor ? fillColor : color,
    };
  });

  return <Animated.View style={[{ flex: 1, borderRadius: 2 }, animated]} />;
}
