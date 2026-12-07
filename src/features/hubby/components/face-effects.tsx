import { colors } from "@/theme/colors";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useEffect, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { EFFECT_MS, useEffects, type Effect } from "../effects";

// Formas em volta do rosto. Coordenadas em pt a partir do centro do rosto
// (os olhos ocupam 62 × 42). Ficam dentro do HubbyFace, então crescem junto
// com ele no item do deck.
//
// Regras:
// - Tudo acontece dos LADOS do rosto. Em cima não: no painel aberto sobram
//   só uns 13 pt entre o rosto e a Dynamic Island.
// - Nada cobre o rosto: o que entra na zona livre (CLEAR_X × CLEAR_Y em volta
//   do centro) fica invisível, seja qual for o efeito.
// - Estilo do app: formas chapadas, cores sólidas da paleta, movimento seco.

/** Meia largura / meia altura da zona livre: o rosto (31 × 21) + margem. */
const CLEAR_X = 42;
const CLEAR_Y = 28;
/** Onde os efeitos de lado começam (fora da zona livre). */
const SIDE_X = 50;

type Particle = {
  icon?: SFSymbol;
  /** Sem ícone: um traço grosso (impacto), uma bola (fumaça) ou um papel (confete). */
  shape?: "traco" | "bola" | "papel";
  color: string;
  size: number;
  from: [number, number];
  to: [number, number];
  /** Inclinação fixa (graus). */
  angle?: number;
  scale?: [number, number];
  delay?: number;
  duration: number;
  /** Estrelas da tontura: rodam em volta da cabeça (só aparecem dos lados). */
  orbit?: { rx: number; ry: number; turns: number; phase: number };
  /** Confete: sai com velocidade (pt no tempo todo) e cai com a gravidade, girando e virando. */
  fall?: { vx: number; vy: number; g: number; spin: number; flips: number };
};

const CONFETE_CORES = [
  colors.laranja,
  colors.limao,
  colors.lavanda,
  colors.rosa,
  colors.ceu,
  colors.verde,
];
const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Confetes saindo dos dois lados do rosto, pra fora, e caindo. Sobem quase
 * nada (no máximo uns 4 pt). `power` 0–1: quantos, quão longe e um pouco maiores.
 */
function confete(count: number, power: number, reach = 1): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      shape: "papel",
      color: CONFETE_CORES[i % CONFETE_CORES.length],
      size: rand(5, 7) * (1 + power * 0.25),
      from: [side * rand(SIDE_X, SIDE_X + 6), rand(-14, 6)],
      to: [0, 0],
      angle: rand(0, 180),
      delay: rand(0, 90),
      duration: 900,
      fall: {
        vx: side * rand(40, 90) * (1 + power) * reach,
        vy: -rand(10, 40),
        g: 110,
        spin: rand(-200, 200),
        flips: rand(1, 2.5),
      },
    };
  });
}

function particlesFor({ kind, side, power }: Effect): Particle[] {
  switch (kind) {
    // Carinho: confete dos lados, mais quanto mais carregado.
    case "confete":
      return confete(Math.round(4 + 6 * power), power);

    // Super do carinho: muito confete, indo bem mais longe.
    case "superconfete":
      return confete(30, 1, 1.6).map((p) => ({ ...p, duration: 1300 }));

    // Soco: estouro no lado do golpe (fora do rosto) e traços saindo pra fora.
    case "impacto": {
      const cx = side * (SIDE_X + 10);
      const burst: Particle = {
        icon: "burst.fill",
        color: colors.laranja,
        size: 24,
        from: [cx, 0],
        to: [cx, 0],
        scale: [0.5, 1.1],
        duration: 280,
      };
      const rays = [-40, 0, 40].map((deg): Particle => {
        const a = ((deg + (side < 0 ? 180 : 0)) * Math.PI) / 180;
        return {
          shape: "traco",
          color: "#fff",
          size: 12,
          from: [cx + Math.cos(a) * 14, Math.sin(a) * 14],
          to: [cx + Math.cos(a) * 28, Math.sin(a) * 28],
          angle: deg + 90,
          duration: 240,
        };
      });
      return [burst, ...rays];
    }

    // Bravo: raio de um lado e fumaça saindo dos dois lados, pra fora.
    case "raiva":
      return [
        {
          icon: "bolt.fill",
          color: colors.mostarda,
          size: 18,
          from: [SIDE_X + 4, -10],
          to: [SIDE_X + 8, -14],
          scale: [0.5, 1],
          duration: 520,
        },
        ...[-1, 1].map((s): Particle => ({
          shape: "bola",
          color: colors.areia,
          size: 9,
          from: [s * SIDE_X, -4],
          to: [s * (SIDE_X + 18), -16],
          scale: [0.5, 1.3],
          delay: s > 0 ? 120 : 0,
          duration: 520,
        })),
      ];

    // Tonto: estrelas rodando em volta da cabeça; só aparecem dos lados.
    case "estrelas":
      return [0, 1, 2].map((i) => ({
        icon: "star.fill" as SFSymbol,
        color: colors.limao,
        size: 12,
        from: [0, 0] as [number, number],
        to: [0, 0] as [number, number],
        duration: EFFECT_MS.estrelas,
        orbit: { rx: 62, ry: 24, turns: 2.5, phase: (i / 3) * Math.PI * 2 },
      }));

    // Feliz: estrelas saindo em leque dos dois lados.
    case "feliz":
      return [-1, 1].flatMap((s) =>
        [-30, 0, 30].map((deg, i): Particle => {
          const a = (deg * Math.PI) / 180;
          return {
            icon: "star.fill",
            color: [colors.limao, colors.laranja, colors.lavanda][i],
            size: i === 1 ? 15 : 12,
            from: [s * SIDE_X, Math.sin(a) * 10],
            to: [s * (SIDE_X + Math.cos(a) * 34), Math.sin(a) * 30],
            scale: [0.5, 1],
            delay: i * 40,
            duration: 560,
          };
        }),
      );

    // Triste: nuvem de chuva ao lado e uma lágrima de cada olho, abaixo dele.
    case "triste":
      return [
        {
          icon: "cloud.rain.fill",
          color: colors.ceu,
          size: 22,
          from: [SIDE_X + 8, -14],
          to: [SIDE_X + 8, -8],
          duration: 1800,
        },
        ...[-1, 1].map((s, i): Particle => ({
          icon: "drop.fill",
          color: colors.ceu,
          size: 9,
          from: [s * 21, CLEAR_Y + 6],
          to: [s * 21, CLEAR_Y + 18],
          delay: 150 + i * 280,
          duration: 800,
        })),
      ];
  }
}

function ParticleView({ p }: { p: Particle }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(
      withDelay(
        p.delay ?? 0,
        withTiming(1, {
          duration: p.duration,
          easing: p.orbit || p.fall ? Easing.linear : Easing.out(Easing.cubic),
        }),
      ),
    );
  }, [t, p]);

  const style = useAnimatedStyle(() => {
    const v = t.value;
    let x = p.from[0] + (p.to[0] - p.from[0]) * v;
    let y = p.from[1] + (p.to[1] - p.from[1]) * v;
    let rotate = p.angle ?? 0;
    let flip = 1;
    if (p.orbit) {
      const a = p.orbit.phase + v * p.orbit.turns * Math.PI * 2;
      x = Math.cos(a) * p.orbit.rx;
      y = Math.sin(a) * p.orbit.ry;
    }
    if (p.fall) {
      x = p.from[0] + p.fall.vx * v;
      y = p.from[1] + p.fall.vy * v + p.fall.g * v * v;
      rotate += p.fall.spin * v;
      flip = Math.cos(v * p.fall.flips * Math.PI * 2);
    }
    const [s0, s1] = p.scale ?? [1, 1];
    // Aparece de uma vez e some só no último quarto.
    let opacity = v === 0 ? 0 : Math.min(1, (1 - v) / 0.25);
    // Zona livre: nada por cima do rosto. As estrelas da tontura somem
    // suavemente ao passar por cima/baixo (só aparecem dos lados).
    const half = p.size / 2;
    if (p.orbit)
      opacity *= Math.max(0, Math.min(1, (Math.abs(x) - CLEAR_X - half) / 10));
    else if (Math.abs(x) < CLEAR_X + half && Math.abs(y) < CLEAR_Y + half)
      opacity = 0;
    return {
      opacity,
      transform: [
        { translateX: x - half },
        { translateY: y - half },
        { rotate: `${rotate}deg` },
        { scale: s0 + (s1 - s0) * Math.min(1, v * 3) },
        { scaleY: flip },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: p.size,
          height: p.size,
          alignItems: "center",
        },
        style,
      ]}
    >
      {p.icon ? (
        <SymbolView name={p.icon} size={p.size} tintColor={p.color} />
      ) : p.shape === "papel" ? (
        <View
          style={{
            width: p.size * 0.55,
            height: p.size,
            borderRadius: 1,
            backgroundColor: p.color,
          }}
        />
      ) : p.shape === "traco" ? (
        <View
          style={{
            width: 4,
            height: p.size,
            borderRadius: 2,
            backgroundColor: p.color,
          }}
        />
      ) : (
        <View
          style={{
            width: p.size,
            height: p.size,
            borderRadius: p.size / 2,
            backgroundColor: p.color,
          }}
        />
      )}
    </Animated.View>
  );
}

function EffectView({ effect }: { effect: Effect }) {
  const particles = useMemo(() => particlesFor(effect), [effect]);
  return particles.map((p, i) => <ParticleView key={i} p={p} />);
}

/** Camada das formas, com origem no centro do rosto (cx, cy), sem pegar toques. */
export function FaceEffects({ cx, cy }: { cx: number; cy: number }) {
  const effects = useEffects();
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: cx, top: cy, width: 0, height: 0 }}
    >
      {effects.map((e) => (
        <EffectView key={e.id} effect={e} />
      ))}
    </View>
  );
}
