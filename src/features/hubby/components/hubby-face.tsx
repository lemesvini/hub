import { colors } from "@/theme/colors";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import {
  faceKickRot,
  faceKickScale,
  faceKickX,
  faceKickY,
  faceLookX,
  faceLookY,
  petCharge,
  petLean,
} from "../layout";
import { FaceEffects } from "./face-effects";

export type Mood =
  | "dormindo"
  | "neutro"
  | "ouvindo"
  | "pensando"
  | "feliz"
  | "confuso"
  | "erro"
  // Reações do touchpad (reactions.ts)
  | "ai"
  | "bravo"
  | "tonto"
  | "carinho"
  | "contente";

// Carinha 2D só com Views (Proposta 6): dois olhos que piscam sozinhos e mudam
// de forma com o estado. Primeira versão, pra mostrar antes de polir.
const EYE_W = 20;
const EYE_H = 30;
const EYE_GAP = 22;
const FACE_W = EYE_W * 2 + EYE_GAP;
const FACE_H = EYE_H * 1.4;
// Troca de estado: mesmo tempo curto dos painéis (150–180 ms).
const MOOD_MS = 160;
const BLINK_EVERY_MS = 3400;

// slant: olhos inclinados pra dentro (graus), cara de bravo.
type Target = {
  open: number;
  left: number;
  lookX: number;
  lookY: number;
  tilt: number;
  slant?: number;
};

const TARGETS: Record<Mood, Target> = {
  dormindo: { open: 0.12, left: 1, lookX: 0, lookY: 4, tilt: 0 },
  neutro: { open: 1, left: 1, lookX: 0, lookY: 0, tilt: 0 },
  ouvindo: { open: 1.15, left: 1, lookX: 0, lookY: 0, tilt: 0 },
  pensando: { open: 0.85, left: 1, lookX: 0, lookY: -4, tilt: 0 },
  feliz: { open: 0.45, left: 1, lookX: 0, lookY: -3, tilt: 0 },
  confuso: { open: 1, left: 0.5, lookX: 0, lookY: 0, tilt: 8 },
  erro: { open: 0.6, left: 1, lookX: 0, lookY: 2, tilt: 0 },
  // Levou um soco: olhos espremidos.
  ai: { open: 0.15, left: 1, lookX: 0, lookY: 2, tilt: 0 },
  // Vários socos: fendas inclinadas pra dentro ("\ /").
  bravo: { open: 0.38, left: 1, lookX: 0, lookY: 3, tilt: 0, slant: 22 },
  // Nocaute: olhos desencontrados, rodando (ver o efeito abaixo).
  tonto: { open: 0.9, left: 0.55, lookX: 0, lookY: 0, tilt: 0 },
  // Carinho: quase fechados, derretendo; contente: o "depois", mais aberto.
  carinho: { open: 0.22, left: 1, lookX: 0, lookY: -3, tilt: 0 },
  contente: { open: 0.4, left: 1, lookX: 0, lookY: -3, tilt: 0 },
};

function eyeColor(mood: Mood) {
  if (mood === "ouvindo" || mood === "carinho" || mood === "contente")
    return colors.lavanda; // cor do Hubby
  if (mood === "erro") return colors.mostarda;
  return "#fff";
}

export function HubbyFace({ mood }: { mood: Mood }) {
  const blink = useSharedValue(1);
  const open = useSharedValue(1);
  const left = useSharedValue(1);
  const lookX = useSharedValue(0);
  const lookY = useSharedValue(0);
  const tilt = useSharedValue(0);
  const slant = useSharedValue(0);

  // Pisca sozinho, sempre (dormindo não aparece: o olho já está fechado).
  useEffect(() => {
    blink.set(
      withRepeat(
        withSequence(
          withDelay(BLINK_EVERY_MS, withTiming(0.1, { duration: 70 })),
          withTiming(1, { duration: 90 }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(blink);
  }, [blink]);

  useEffect(() => {
    const t = TARGETS[mood];
    open.set(withTiming(t.open, { duration: MOOD_MS }));
    left.set(withTiming(t.left, { duration: MOOD_MS }));
    lookY.set(withTiming(t.lookY, { duration: MOOD_MS }));
    slant.set(withTiming(t.slant ?? 0, { duration: MOOD_MS }));
    // Tonto: a cabeça gira em roda (x e y defasados) e balança.
    tilt.set(
      mood === "tonto"
        ? withRepeat(
            withSequence(
              withTiming(-12, { duration: 300 }),
              withTiming(12, { duration: 300 }),
            ),
            -1,
            true,
          )
        : withTiming(t.tilt, { duration: MOOD_MS }),
    );
    lookY.set(
      mood === "tonto"
        ? withSequence(
            withTiming(-6, { duration: 150 }),
            withRepeat(
              withSequence(
                withTiming(6, { duration: 300 }),
                withTiming(-6, { duration: 300 }),
              ),
              -1,
            ),
          )
        : withTiming(t.lookY, { duration: MOOD_MS }),
    );
    // Pensando: olhos vão de um lado pro outro, procurando.
    lookX.set(
      mood === "pensando"
        ? withRepeat(
            withSequence(
              withTiming(-6, { duration: 380 }),
              withTiming(6, { duration: 380 }),
            ),
            -1,
            true,
          )
        : mood === "tonto"
          ? withRepeat(
              withSequence(
                withTiming(-7, { duration: 300 }),
                withTiming(7, { duration: 300 }),
              ),
              -1,
              true,
            )
          : withTiming(t.lookX, { duration: MOOD_MS }),
    );
  }, [mood, open, left, lookX, lookY, tilt, slant]);

  // Soco (tranco pro lado e amassa) e carinho (inclina com o dedo) vêm de fora.
  const faceStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lookX.value + faceLookX.value + faceKickX.value + petLean.value * 6 },
      { translateY: lookY.value + faceLookY.value + faceKickY.value },
      { rotate: `${tilt.value + faceKickRot.value + petLean.value * 10}deg` },
      // Carinho carregando: cresce até 18% antes do super.
      { scale: faceKickScale.value * (1 + 0.18 * petCharge.value) },
    ],
  }));
  // Amassa primeiro, depois inclina: com slant, o olho vira uma fenda torta.
  const leftStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${slant.value}deg` },
      { scaleY: open.value * left.value * blink.value },
    ],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${-slant.value}deg` },
      { scaleY: open.value * blink.value },
    ],
  }));

  const eye = {
    width: EYE_W,
    height: EYE_H,
    borderRadius: EYE_W / 2,
    backgroundColor: eyeColor(mood),
  };

  return (
    <View
      style={{
        // Tamanho fixo: as formas em volta usam o centro exato do rosto.
        width: FACE_W,
        height: FACE_H,
        justifyContent: "center",
        opacity: mood === "dormindo" ? 0.45 : 1,
      }}
    >
      <Animated.View
        style={[{ flexDirection: "row", gap: EYE_GAP }, faceStyle]}
      >
        {mood === "tonto" ? (
          // Nocaute: os olhos viram espirais rodando (a esquerda menor).
          <>
            <Spiral size={EYE_W * 1.1} />
            <Spiral size={EYE_W * 1.5} reverse />
          </>
        ) : (
          <>
            <Animated.View style={[eye, leftStyle]} />
            <Animated.View style={[eye, rightStyle]} />
          </>
        )}
      </Animated.View>
      <FaceEffects cx={FACE_W / 2} cy={FACE_H / 2} />
    </View>
  );
}

function Spiral({ size, reverse }: { size: number; reverse?: boolean }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.set(
      withRepeat(withTiming(1, { duration: 700, easing: Easing.linear }), -1),
    );
    return () => cancelAnimation(spin);
  }, [spin]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(reverse ? -360 : 360) * spin.value}deg` }],
  }));
  return (
    <Animated.View
      style={[
        {
          width: EYE_W,
          height: EYE_H,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <SymbolView name="hurricane" size={size} weight="bold" tintColor="#fff" />
    </Animated.View>
  );
}
