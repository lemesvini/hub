import { Text } from "@/components/text";
import { useEffect, useState } from "react";
import { View, type StyleProp, type TextStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const GAP = 48;
const SPEED = 40; // px/s
const PAUSE = 1200;

/**
 * Texto de uma linha: se não cabe, passa uma volta como letreiro.
 * Chama onEnd quando terminou de mostrar (cabe: depois de holdMs).
 */
export function Marquee({
  text,
  style,
  holdMs,
  onEnd,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  holdMs: number;
  onEnd: () => void;
}) {
  const [boxW, setBoxW] = useState(0);
  const [textW, setTextW] = useState(0);
  const x = useSharedValue(0);
  const overflow = boxW > 0 && textW > boxW;

  useEffect(() => {
    if (!boxW || !textW) return;
    x.value = 0;
    if (!overflow) {
      const t = setTimeout(onEnd, holdMs);
      return () => clearTimeout(t);
    }
    const dist = textW + GAP;
    x.value = withDelay(
      PAUSE,
      withTiming(
        -dist,
        { duration: (dist / SPEED) * 1000, easing: Easing.linear },
        (done) => {
          if (done) scheduleOnRN(onEnd);
        },
      ),
    );
    return () => cancelAnimation(x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, boxW, textW, overflow]);

  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      pointerEvents="none"
      onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
      style={{ overflow: "hidden" }}
    >
      <Animated.View
        style={[
          {
            flexDirection: "row",
            width: 10000,
            paddingLeft: overflow ? 0 : Math.max(0, (boxW - textW) / 2),
          },
          anim,
        ]}
      >
        <Text onLayout={(e) => setTextW(e.nativeEvent.layout.width)} style={style}>
          {text}
        </Text>
        {overflow && <Text style={[style, { marginLeft: GAP }]}>{text}</Text>}
      </Animated.View>
    </View>
  );
}
