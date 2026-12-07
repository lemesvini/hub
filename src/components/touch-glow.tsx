import { colors } from "@/theme/colors";
import { View } from "react-native";
import { useManualGesture, type GestureTouchEvent } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

// Tamanho da janela (elipse) que revela a grade, e o passo da grade.
const WIDTH = 240;
const HEIGHT = 150;
const CELL = 20;
const LINE_COLOR = "rgba(0,0,0,0.16)";
// Cor do fundo atrás do touchpad: a borda da janela esfuma pra ela.
const FADE_COLOR = colors.papel;

// Linhas suficientes pra cobrir a janela mesmo deslocada até uma célula.
const V_LINES = Array.from({ length: Math.ceil(WIDTH / CELL) + 2 }, (_, i) => i * CELL);
const H_LINES = Array.from({ length: Math.ceil(HEIGHT / CELL) + 2 }, (_, i) => i * CELL);

// Resto positivo dentro de uma célula (o % do JS dá negativo pra v < 0).
function cellOffset(v: number) {
  "worklet";
  return ((v % CELL) + CELL) % CELL;
}

/**
 * Grade fixa no touchpad, revelada só ao redor do dedo enquanto ele encosta.
 * A janela anda com o dedo, mas as linhas são contra-deslocadas pra ficarem
 * alinhadas à grade do touchpad inteiro (não andam junto).
 * Junte `gesture` aos gestos do touchpad com `useSimultaneousGestures` e
 * renderize `glow` como primeiro filho da View do touchpad (com overflow hidden).
 * O gesto é manual e nunca ativa: só observa os toques, sem roubar tap/pan.
 */
export function useTouchGlow() {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const visible = useSharedValue(0);

  const follow = (e: GestureTouchEvent) => {
    "worklet";
    const touch = e.allTouches[0];
    if (!touch) return;
    x.value = touch.x;
    y.value = touch.y;
  };

  const gesture = useManualGesture({
    onTouchesDown: (e) => {
      "worklet";
      follow(e);
      visible.value = withTiming(1, { duration: 120 });
    },
    onTouchesMove: follow,
    onTouchesUp: (e) => {
      "worklet";
      if (e.numberOfTouches > 0) return;
      visible.value = withTiming(0, { duration: 220 });
    },
    onTouchesCancel: () => {
      "worklet";
      visible.value = withTiming(0, { duration: 220 });
    },
  });

  const windowStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [{ translateX: x.value - WIDTH / 2 }, { translateY: y.value - HEIGHT / 2 }],
  }));

  // Desfaz o deslocamento da janela dentro de uma célula, pra linha cair
  // sempre nos múltiplos de CELL do touchpad.
  const gridStyle = useAnimatedStyle(() => {
    const left = x.value - WIDTH / 2;
    const top = y.value - HEIGHT / 2;
    return { transform: [{ translateX: -cellOffset(left) }, { translateY: -cellOffset(top) }] };
  });

  const glow = (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: 0, top: 0, width: WIDTH, height: HEIGHT, overflow: "hidden" },
        windowStyle,
      ]}
    >
      <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, gridStyle]}>
        {V_LINES.map((left) => (
          <View
            key={`v${left}`}
            style={{
              position: "absolute",
              left,
              top: 0,
              width: 1,
              height: HEIGHT + 2 * CELL,
              backgroundColor: LINE_COLOR,
            }}
          />
        ))}
        {H_LINES.map((top) => (
          <View
            key={`h${top}`}
            style={{
              position: "absolute",
              top,
              left: 0,
              height: 1,
              width: WIDTH + 2 * CELL,
              backgroundColor: LINE_COLOR,
            }}
          />
        ))}
      </Animated.View>
      {/* Esfuma as linhas pra cor do fundo: centro limpo, borda = fundo. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(ellipse closest-side, ${FADE_COLOR}00 0%, ${FADE_COLOR}00 15%, ${FADE_COLOR} 100%)`,
        }}
      />
    </Animated.View>
  );

  return { gesture, glow };
}
