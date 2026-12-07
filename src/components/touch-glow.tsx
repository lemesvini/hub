import { colors } from "@/theme/colors";
import { useMemo } from "react";
import { View } from "react-native";
import { useManualGesture, type GestureTouchEvent } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

// Tamanho da janela (elipse) que revela a grade, e o passo da grade.
const WIDTH = 240;
const HEIGHT = 150;
const CELL = 20;
const LINE_COLOR = "rgba(0,0,0,0.16)";
// Cor do fundo atrás do touchpad: a borda da janela esfuma pra ela.
const FADE_COLOR = colors.papel;

// Resto positivo dentro de uma célula (o % do JS dá negativo pra v < 0).
function cellOffset(v: number) {
  "worklet";
  return ((v % CELL) + CELL) % CELL;
}

/**
 * Linhas da grade pra cobrir uma janela de até `width` × `height`, mesmo
 * deslocada até uma célula. `style` faz o contra-deslocamento.
 */
function GridLines({ width, height, style }: { width: number; height: number; style: object }) {
  const [v, h] = useMemo(
    () => [
      Array.from({ length: Math.ceil(width / CELL) + 2 }, (_, i) => i * CELL),
      Array.from({ length: Math.ceil(height / CELL) + 2 }, (_, i) => i * CELL),
    ],
    [width, height],
  );
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      {v.map((left) => (
        <View
          key={`v${left}`}
          style={{ position: "absolute", left, top: 0, width: 1, height: height + 2 * CELL, backgroundColor: LINE_COLOR }}
        />
      ))}
      {h.map((top) => (
        <View
          key={`h${top}`}
          style={{ position: "absolute", top, left: 0, height: 1, width: width + 2 * CELL, backgroundColor: LINE_COLOR }}
        />
      ))}
    </Animated.View>
  );
}

/**
 * Janela da grade centrada em (`x`, `y`), coordenadas do touchpad. É o que
 * aparece embaixo do dedo; o onboarding usa pra mostrar um dedo de mentira.
 */
export function GridWindow({
  x,
  y,
  visible,
}: {
  x: SharedValue<number>;
  y: SharedValue<number>;
  visible: SharedValue<number>;
}) {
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

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: 0, top: 0, width: WIDTH, height: HEIGHT, overflow: "hidden" },
        windowStyle,
      ]}
    >
      <GridLines width={WIDTH} height={HEIGHT} style={gridStyle} />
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
}

// Flash: a janela cresce do centro até passar dos cantos (√2 ≈ 1,41 já cobre).
const FLASH_MIN = 0.1;
const FLASH_MAX = 1.6;

/**
 * Anel da grade saindo do meio do touchpad até as bordas (`progress` 0 → 1),
 * o mesmo desenho de quando o dedo encosta. Some no fim do caminho.
 */
export function GridFlash({
  progress,
  width,
  height,
}: {
  progress: SharedValue<number>;
  width: number;
  height: number;
}) {
  const windowStyle = useAnimatedStyle(() => {
    const s = FLASH_MIN + (FLASH_MAX - FLASH_MIN) * progress.value;
    const w = width * s;
    const h = height * s;
    const p = progress.value;
    return {
      width: w,
      height: h,
      opacity: p <= 0 || p >= 1 ? 0 : p < 0.15 ? p / 0.15 : p > 0.55 ? (1 - p) / 0.45 : 1,
      transform: [{ translateX: (width - w) / 2 }, { translateY: (height - h) / 2 }],
    };
  });

  const gridStyle = useAnimatedStyle(() => {
    const s = FLASH_MIN + (FLASH_MAX - FLASH_MIN) * progress.value;
    const left = (width - width * s) / 2;
    const top = (height - height * s) / 2;
    return { transform: [{ translateX: -cellOffset(left) }, { translateY: -cellOffset(top) }] };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", left: 0, top: 0, overflow: "hidden" }, windowStyle]}
    >
      <GridLines width={width * FLASH_MAX} height={height * FLASH_MAX} style={gridStyle} />
      {/* Anel: centro e borda = fundo; as linhas só aparecem numa faixa perto da borda. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(ellipse closest-side, ${FADE_COLOR} 0%, ${FADE_COLOR} 50%, ${FADE_COLOR}00 78%, ${FADE_COLOR} 100%)`,
        }}
      />
    </Animated.View>
  );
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

  const glow = <GridWindow x={x} y={y} visible={visible} />;

  return { gesture, glow };
}
