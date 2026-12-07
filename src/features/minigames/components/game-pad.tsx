import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useRef, useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  useManualGesture,
  type GestureTouchEvent,
} from "react-native-gesture-handler";
import { selectHaptic, tickHaptic } from "../../../../modules/touch-haptics";
import { pressButton, releaseButton } from "../minigames-store";
import type { Direction, GameButton } from "../types";

// Cada botão é um gesto manual separado: dá pra segurar o D-pad e apertar
// A ao mesmo tempo (o responder do RN só aceita um toque por vez).

const INK = "#0F0F0F";

// Disposição do modelo do Figma, com botões maiores, em fração da largura (W)
// e altura (H) do controle. x/y são centros; tamanhos são fração de W.
const LAYOUT = {
  dpad: { size: 0.3, x: 0.22, y: 0.4 },
  a: { x: 0.855, y: 0.29 },
  b: { x: 0.715, y: 0.55 },
  face: 0.16,
  pill: { width: 0.11, height: 0.04, y: 0.86, x: [0.43, 0.57] },
};
// Área de toque além do desenho. O D-pad reconhece numa zona 1,6× maior que
// a cruz; A/B e select/start ganham uma margem (sem A e B se sobreporem).
const DPAD_ZONE = 1.6;
const FACE_SLOP = 8;
const PILL_SLOP = 12;

type GamePadProps = {
  style?: StyleProp<ViewStyle>;
  /** Raio dos cantos de cima (encostam no deck). */
  topRadius: number;
  /** Raio dos cantos de baixo: concêntrico com a tela do aparelho. */
  bottomRadius: number;
};

/** Controle no lugar do touchpad, com moldura de sombra interna (sem borda). */
export function GamePad({ style, topRadius, bottomRadius }: GamePadProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width: W, height: H } = size;

  const dpad = LAYOUT.dpad.size * W;
  const face = LAYOUT.face * W;
  const pillW = LAYOUT.pill.width * W;
  const pillH = LAYOUT.pill.height * W;
  // Posiciona pelo centro.
  const at = (x: number, y: number, w: number, h: number): ViewStyle => ({
    position: "absolute",
    left: x * W - w / 2,
    top: y * H - h / 2,
  });

  return (
    <View
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={[
        {
          borderTopLeftRadius: topRadius,
          borderTopRightRadius: topRadius,
          borderBottomLeftRadius: bottomRadius,
          borderBottomRightRadius: bottomRadius,
          borderCurve: "continuous",
          backgroundColor: colors.papel,
          boxShadow:
            "inset 0 4px 10px rgba(0,0,0,0.24), inset 0 -2px 6px rgba(0,0,0,0.10)",
        },
        style,
      ]}
    >
      {W > 0 && (
        <>
          <View
            style={at(
              LAYOUT.dpad.x,
              LAYOUT.dpad.y,
              dpad * DPAD_ZONE,
              dpad * DPAD_ZONE,
            )}
          >
            <DPad size={dpad} zone={dpad * DPAD_ZONE} />
          </View>
          <View
            style={at(
              LAYOUT.a.x,
              LAYOUT.a.y,
              face + 2 * FACE_SLOP,
              face + 2 * FACE_SLOP,
            )}
          >
            <FaceButton
              button="a"
              label="A"
              color={colors.lavanda}
              size={face}
            />
          </View>
          <View
            style={at(
              LAYOUT.b.x,
              LAYOUT.b.y,
              face + 2 * FACE_SLOP,
              face + 2 * FACE_SLOP,
            )}
          >
            <FaceButton button="b" label="B" color={colors.verde} size={face} />
          </View>
          <View
            style={at(
              LAYOUT.pill.x[0],
              LAYOUT.pill.y,
              pillW + 2 * PILL_SLOP,
              pillH + 2 * PILL_SLOP,
            )}
          >
            <Pill button="select" width={pillW} height={pillH} />
          </View>
          <View
            style={at(
              LAYOUT.pill.x[1],
              LAYOUT.pill.y,
              pillW + 2 * PILL_SLOP,
              pillH + 2 * PILL_SLOP,
            )}
          >
            <Pill button="start" width={pillW} height={pillH} />
          </View>
        </>
      )}
    </View>
  );
}

// ── Botões ───────────────────────────────────────────────────────────────

function usePress(button: GameButton) {
  const [pressed, setPressed] = useState(false);
  const gesture = useManualGesture({
    runOnJS: true,
    onTouchesDown: () => {
      setPressed(true);
      selectHaptic();
      pressButton(button);
    },
    onTouchesUp: (e) => {
      if (e.numberOfTouches > 0) return;
      setPressed(false);
      releaseButton(button);
    },
    onTouchesCancel: () => {
      setPressed(false);
      releaseButton(button);
    },
  });
  return { gesture, pressed };
}

function FaceButton({
  button,
  label,
  color,
  size,
}: {
  button: GameButton;
  label: string;
  color: string;
  size: number;
}) {
  const { gesture, pressed } = usePress(button);
  return (
    <GestureDetector gesture={gesture}>
      {/* A área de toque é a View de fora (com FACE_SLOP de margem). */}
      <View style={{ padding: FACE_SLOP }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: INK,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: pressed ? 0.92 : 1 }],
          }}
        >
          <Text style={{ color, fontSize: size * 0.4, fontWeight: "700" }}>
            {label}
          </Text>
        </View>
      </View>
    </GestureDetector>
  );
}

function Pill({
  button,
  width,
  height,
}: {
  button: GameButton;
  width: number;
  height: number;
}) {
  const { gesture, pressed } = usePress(button);
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ padding: PILL_SLOP }}>
        <View
          style={{
            width,
            height,
            borderRadius: height * 0.3,
            backgroundColor: INK,
            opacity: pressed ? 0.6 : 1,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          }}
        />
      </View>
    </GestureDetector>
  );
}

// ── D-pad ────────────────────────────────────────────────────────────────

// Raio do miolo morto: ali o dedo mantém a direção que já estava.
const DEAD = 8;

/** `size` = a cruz desenhada; `zone` = a área quadrada (maior) que reconhece o toque. */
function DPad({ size, zone }: { size: number; zone: number }) {
  const [dir, setDir] = useState<Direction | null>(null);
  const current = useRef<Direction | null>(null);

  const change = (next: Direction | null) => {
    if (next === current.current) return;
    if (current.current) releaseButton(current.current);
    current.current = next;
    setDir(next);
    if (next) {
      tickHaptic();
      pressButton(next);
    }
  };

  // Direção pelo eixo dominante a partir do centro; deslizar o dedo troca.
  const track = (e: GestureTouchEvent) => {
    const touch = e.allTouches[0];
    if (!touch) return;
    const dx = touch.x - zone / 2;
    const dy = touch.y - zone / 2;
    if (Math.hypot(dx, dy) < DEAD) return;
    change(
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? "right"
          : "left"
        : dy > 0
          ? "down"
          : "up",
    );
  };

  const gesture = useManualGesture({
    runOnJS: true,
    onTouchesDown: track,
    onTouchesMove: track,
    onTouchesUp: (e) => {
      if (e.numberOfTouches === 0) change(null);
    },
    onTouchesCancel: () => change(null),
  });

  // Braço com ~37% da cruz, como no modelo.
  const arm = size * 0.37;
  const offset = (size - arm) / 2;
  const radius = arm * 0.25;
  // Afunda um pouco pro lado apertado.
  const tilt =
    dir === "left" || dir === "right"
      ? { rotateY: `${dir === "left" ? -10 : 10}deg` }
      : { rotateX: `${dir === "up" ? 10 : dir === "down" ? -10 : 0}deg` };

  const highlight: Record<Direction, ViewStyle> = {
    up: { top: 0, left: offset, width: arm, height: offset },
    down: { bottom: 0, left: offset, width: arm, height: offset },
    left: { left: 0, top: offset, width: offset, height: arm },
    right: { right: 0, top: offset, width: offset, height: arm },
  };

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{
          width: zone,
          height: zone,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            transform: [{ perspective: 400 }, tilt],
          }}
        >
          <View
            style={{
              position: "absolute",
              top: offset,
              left: 0,
              width: size,
              height: arm,
              borderRadius: radius,
              backgroundColor: INK,
            }}
          />
          <View
            style={{
              position: "absolute",
              left: offset,
              top: 0,
              width: arm,
              height: size,
              borderRadius: radius,
              backgroundColor: INK,
            }}
          />
          {dir && (
            <View
              style={[
                {
                  position: "absolute",
                  borderRadius: radius,
                  backgroundColor: "#3A3A3A",
                },
                highlight[dir],
              ]}
            />
          )}
        </View>
      </View>
    </GestureDetector>
  );
}
