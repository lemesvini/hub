import type { DeckItem } from "@/components/action-deck";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";
import { DeckNoticePill } from "./components/deck-notice-pill";
import { HubbyFace } from "./components/hubby-face";
import { pressDeckNotice, useDeckNotice } from "./deck-notice";
import { openHubby } from "./hubby-store";
import { DECK_EYES_SCALE } from "./layout";
import { useModelFile } from "./model/model-files";
import { isOnboarding, ONBOARDING_LINES, useOnboarding, type OnboardingPhase } from "./onboarding";
import { deckTap, petEnd, petMove, petStart, useReaction } from "./reactions";

/**
 * Só os olhos, um pouco maiores, no centro do deck: é de onde o rosto do painel
 * sai ao abrir. Sem o modelo baixado, ficam "dormindo", como no painel.
 */
function DeckEyes() {
  const ready = useModelFile().status === "ready";
  const reaction = useReaction();
  const onboarding = useOnboarding();
  // No onboarding quem manda no rosto é a apresentação (acorda mesmo sem o modelo).
  const mood = onboarding ? onboarding.mood : ready ? (reaction ?? "neutro") : "dormindo";
  return (
    <View style={{ transform: [{ scale: DECK_EYES_SCALE }] }}>
      <HubbyFace mood={mood} />
    </View>
  );
}

/**
 * Toques na tela do deck, por cima dos olhos (a caixa de texto fica por cima
 * desta camada). Um toque abre o Hubby (espera ~0,25 s pra ver se vem outro);
 * toques seguidos são socos; passar o dedo indo e voltando é carinho.
 */
function DeckTouch() {
  const onboarding = useOnboarding();
  const width = useRef(0);
  const pan = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onActivate: petStart,
    onUpdate: (e) => {
      petMove(e.translationX, e.velocityX);
    },
    onFinalize: () => {
      petEnd();
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (!e.canceled)
        deckTap(e.x < width.current / 2 ? -1 : 1, () => openHubby());
    },
  });
  const gesture = useCompetingGestures(pan, tap);
  // Onboarding: comandos bloqueados.
  if (onboarding) return null;
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
      />
    </GestureDetector>
  );
}

/**
 * Caixa de texto embaixo dos olhos (só aparência): o toque abre o Hubby já
 * digitando. Sem o modelo, mostra o progresso do download (ou que falta baixar).
 * Uma notificação (deck-notice) toma o lugar dela por uns segundos.
 */
function DeckTextBox() {
  const file = useModelFile();
  const onboarding = useOnboarding();
  const notice = useDeckNotice();
  if (onboarding) return <OnboardingLine phase={onboarding.phase} shown={onboarding.words} />;
  const label =
    file.status === "ready"
      ? "Toque para digitar…"
      : file.status === "downloading"
        ? `Baixando ${Math.round(file.progress * 100)}%`
        : "Toque para baixar…";
  return (
    <View
      style={{
        width: 240,
        height: 40,
        justifyContent: "center",
        paddingHorizontal: 16,
      }}
    >
      {notice ? (
        <DeckNoticePill notice={notice} />
      ) : (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)}>
          <Text
            numberOfLines={1}
            style={{
              color: "rgba(255,255,255,0.35)",
              fontSize: 13,
              fontWeight: "600",
              textAlign: "center",
            }}
          >
            {label}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * O que o Hubby diz no onboarding, no lugar da caixa de texto: as palavras
 * entram uma por uma (o store dita o ritmo e o haptic) e a frase anterior
 * se apaga quando vem a próxima.
 */
function OnboardingLine({ phase, shown }: { phase: OnboardingPhase; shown: number }) {
  const words = ONBOARDING_LINES[phase];
  return (
    <View style={{ width: 330, height: 64 }}>
      <Animated.View
        key={phase}
        exiting={FadeOut.duration(400)}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "flex-end",
          columnGap: 6,
        }}
      >
        {words.slice(0, shown).map((word, i) => (
          <Word key={i} word={word} current={i === shown - 1} />
        ))}
      </Animated.View>
    </View>
  );
}

const WORD_EASE = Easing.out(Easing.cubic);
const WORD_TEXT = { fontSize: 20, lineHeight: 28, fontWeight: "600" as const };

/**
 * Uma palavra da legenda ao vivo: entra laranja (é a que está sendo dita) e,
 * quando chega a próxima, esfria pra branco. Se a linha recentraliza, desliza
 * até o lugar novo em vez de pular.
 */
function Word({ word, current }: { word: string; current: boolean }) {
  const t = useSharedValue(0);
  const hot = useSharedValue(1);
  useEffect(() => {
    t.set(withTiming(1, { duration: 420, easing: WORD_EASE }));
  }, [t]);
  useEffect(() => {
    if (!current) hot.set(withTiming(0, { duration: 600, easing: WORD_EASE }));
  }, [current, hot]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * 5 }],
  }));
  const hotStyle = useAnimatedStyle(() => ({ opacity: hot.value }));
  return (
    <Animated.View layout={LinearTransition.duration(260).easing(WORD_EASE)} style={style}>
      <Text style={[WORD_TEXT, { color: "rgba(255,255,255,0.9)" }]}>{word}</Text>
      <Animated.View style={[{ position: "absolute", top: 0, left: 0 }, hotStyle]}>
        <Text style={[WORD_TEXT, { color: colors.laranja }]}>{word}</Text>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * Item do Hubby no deck (Proposta 4), o primeiro. Um toque no touchpad ou em
 * qualquer lugar do deck abre o Hubby sem ouvir; a caixa de texto abre já com o teclado.
 * Na tela do deck também dá pra fazer carinho e dar socos (DeckTouch).
 * Ouvir é só pelo botão power.
 */
export const hubbyItem: DeckItem = {
  key: "hubby",
  content: DeckEyes,
  description: DeckTextBox,
  overlay: DeckTouch,
  onDescriptionPress: () => {
    if (isOnboarding() || pressDeckNotice()) return;
    openHubby({ typing: true });
  },
  onPress: () => openHubby(),
};
