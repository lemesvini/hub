import { GridFlash, GridWindow } from "@/components/touch-glow";
import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue } from "react-native-reanimated";
import {
  fingerDown,
  fingerHold,
  fingerPress,
  fingerX,
  fingerY,
  flashProgress,
} from "../onboarding";

const FINGER = 46;

/**
 * Touchpad durante o onboarding: sem gestos (tudo bloqueado), só o flash da
 * grade e o dedo de mentira fazendo os gestos.
 */
export function OnboardingTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      style={[{ overflow: "hidden" }, style]}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      {size.width > 0 && (
        <>
          <GridFlash progress={flashProgress} width={size.width} height={size.height} />
          <GhostFinger width={size.width} height={size.height} />
        </>
      )}
    </View>
  );
}

function GhostFinger({ width, height }: { width: number; height: number }) {
  const x = useDerivedValue(() => width / 2 + fingerX.value);
  const y = useDerivedValue(() => height / 2 + fingerY.value);

  const tipStyle = useAnimatedStyle(() => ({
    opacity: fingerDown.value,
    transform: [
      { translateX: x.value - FINGER / 2 },
      { translateY: y.value - FINGER / 2 },
      { scale: (0.85 + 0.15 * fingerDown.value) * (1 - 0.12 * fingerPress.value) },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: fingerHold.value * fingerDown.value,
    transform: [
      { translateX: x.value - FINGER / 2 },
      { translateY: y.value - FINGER / 2 },
      { scale: 1 + 0.45 * fingerHold.value },
    ],
  }));

  return (
    <>
      <GridWindow x={x} y={y} visible={fingerDown} />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: FINGER,
            height: FINGER,
            borderRadius: FINGER / 2,
            borderWidth: 2,
            borderColor: "rgba(0,0,0,0.18)",
          },
          ringStyle,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: FINGER,
            height: FINGER,
            borderRadius: FINGER / 2,
            backgroundColor: "rgba(0,0,0,0.12)",
          },
          tipStyle,
        ]}
      />
    </>
  );
}
