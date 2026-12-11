import { Soundwave } from "@/components/soundwave";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { useEffect, useMemo, useState } from "react";
import { SymbolView } from "expo-symbols";
import {
  Alert,
  InputAccessoryView,
  Keyboard,
  Pressable,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  setInput,
  showLongReply,
  startModel,
  submit,
  useHubby,
} from "../hubby-store";
import { getIntents } from "../intents/registry";
import { useReaction } from "../reactions";
import {
  DECK_EYES_SCALE,
  openProgress,
  panelHeight,
  powerCenterY,
  WAVE_HEIGHT,
} from "../layout";
import {
  downloadModel,
  formatBytes,
  MODEL_BYTES,
  useModelFile,
} from "../model/model-files";
import { hubbyLevels, WAVE_BARS } from "../voice";
import { ActivityList } from "./activity-list";
import { AnswerPanel } from "./answer-panel";
import { HubbyFace, type Mood } from "./hubby-face";
import { Marquee } from "./marquee";
import {
  ACTIVITY_RIGHT,
  HUBBY_COLOR,
  POWER_COLOR,
  POWER_GROWN_WIDTH,
} from "./power-button";

// Mesmas medidas do index.tsx: deck com 60% da tela e margem 4.
const KEYBOARD_BAR = "hubby-keyboard-bar";
const DECK_HEIGHT = 0.6;
const CANVAS_MARGIN = 4;
// Painel: espaço embaixo e altura do bloco pedido + resposta (abaixo dos olhos).
const PANEL_PAD_BOTTOM = 22;
const BOTTOM_BLOCK = 76;
const FACE_HEIGHT = 42;
/** Tempo de cada sugestão no campo vazio. */
const SUGGESTION_MS = 4000;

const REPLY_TEXT = {
  fontSize: 13,
  lineHeight: 18,
  textAlign: "center",
} as const;

function useMood(): Mood {
  const s = useHubby();
  const ready = useModelFile().status === "ready";
  const reaction = useReaction();
  if (!ready || s.loading) return "dormindo";
  if (s.thinking) return "pensando";
  if (s.listening) return "ouvindo";
  // Carinho e socos no touchpad: passam por cima do resto enquanto duram.
  return reaction ?? s.outcome;
}

/**
 * Hubby aberto, no lugar do deck: o deck encolhe até virar o painel preto do
 * topo, e os olhos do item do deck descem junto até o lugar deles no painel.
 * Embaixo aparecem a onda (na altura do botão power) e as atividades.
 */
export function HubbyView({
  style,
  titleTop,
  fromDeckItem,
}: {
  style?: StyleProp<ViewStyle>;
  titleTop: number;
  /** Aberto a partir do item do Hubby: os olhos saem do centro do deck. Senão, só aparecem no lugar. */
  fromDeckItem: boolean;
}) {
  const { height } = useWindowDimensions();
  const deckH = height * DECK_HEIGHT;
  const panelH = panelHeight(height);
  const waveH = height * WAVE_HEIGHT;
  // Coordenadas dentro do container (que começa CANVAS_MARGIN abaixo do topo).
  const waveTop = powerCenterY(height) - waveH / 2 - CANVAS_MARGIN;
  // Atividades com folga abaixo da onda e do botão power crescido.
  const listTop = waveTop + waveH + 40;
  // Centro dos olhos: no deck (onde o item mostra os olhos) → no painel.
  const faceFrom = deckH / 2;
  const faceTo =
    titleTop + (panelH - titleTop - PANEL_PAD_BOTTOM - BOTTOM_BLOCK) / 2;

  // Resposta longa: o painel cresce de volta até o tamanho do deck, os olhos
  // sobem pro topo e a resposta ocupa o meio. A onda e as atividades ficam
  // por baixo, escondidas.
  const { listening, answer } = useHubby();
  const answerProgress = useSharedValue(0);
  useEffect(() => {
    answerProgress.value = withTiming(answer ? 1 : 0, { duration: 320 });
  }, [answer, answerProgress]);
  // Guarda o último texto pra ele continuar lá enquanto o painel encolhe.
  const [shownAnswer, setShownAnswer] = useState(answer);
  if (answer && answer !== shownAnswer) setShownAnswer(answer);
  const faceTop = titleTop + FACE_HEIGHT / 2;

  const panelStyle = useAnimatedStyle(() => {
    const h = deckH + (panelH - deckH) * openProgress.value;
    return { height: h + (deckH - h) * answerProgress.value };
  });
  const faceStyle = useAnimatedStyle(() => {
    const p = openProgress.value;
    const target = faceTo + (faceTop - faceTo) * answerProgress.value;
    if (!fromDeckItem) {
      // Veio de outro item: o rosto surge (e some) no lugar dele, sem atravessar o deck.
      return {
        opacity: interpolate(p, [0.4, 1], [0, 1], Extrapolation.CLAMP),
        transform: [
          { translateY: target - FACE_HEIGHT / 2 },
          { scale: 0.7 + 0.3 * p },
        ],
      };
    }
    return {
      opacity: 1,
      transform: [
        { translateY: faceFrom + (target - faceFrom) * p - FACE_HEIGHT / 2 },
        { scale: DECK_EYES_SCALE + (1 - DECK_EYES_SCALE) * p },
      ],
    };
  });
  // O resto aparece no fim do encolhimento e some no começo do fechar.
  const contentStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(openProgress.value, [0.6, 1], [0, 1], Extrapolation.CLAMP) *
      (1 - answerProgress.value),
  }));
  const answerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      answerProgress.value,
      [0.5, 1],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  const belowStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(openProgress.value, [0.5, 1], [0, 1], Extrapolation.CLAMP) *
      (1 - answerProgress.value),
    transform: [{ translateY: (1 - openProgress.value) * 12 }],
  }));

  const mood = useMood();

  return (
    <View style={style}>
      <Animated.View
        style={[
          { backgroundColor: "#000", borderRadius: 50, overflow: "hidden" },
          panelStyle,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              alignItems: "center",
            },
            faceStyle,
          ]}
        >
          <HubbyFace mood={mood} />
        </Animated.View>
        <Animated.View
          pointerEvents={answer ? "none" : "auto"}
          style={[
            {
              flex: 1,
              justifyContent: "flex-end",
              paddingHorizontal: 28,
              paddingBottom: PANEL_PAD_BOTTOM,
            },
            contentStyle,
          ]}
        >
          <PanelBottom />
        </Animated.View>
        {shownAnswer && (
          <AnswerPanel
            text={shownAnswer.text}
            resultados={shownAnswer.resultados}
            faceCenter={faceTop}
            textTop={faceTop + FACE_HEIGHT / 2 + 24}
            textRight={POWER_GROWN_WIDTH - CANVAS_MARGIN + 8}
            pointerEvents={answer ? "box-none" : "none"}
            style={answerStyle}
          />
        )}
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: waveTop,
            height: waveH,
            left: 0,
            right: POWER_GROWN_WIDTH - CANVAS_MARGIN,
            justifyContent: "center",
          },
          belowStyle,
        ]}
      >
        <Soundwave
          levels={hubbyLevels}
          bars={WAVE_BARS}
          color={POWER_COLOR}
          maxHeight={waveH}
          dimmed={!listening}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={answer ? "none" : "auto"}
        style={[
          {
            position: "absolute",
            top: listTop,
            bottom: 0,
            left: 12,
            right: ACTIVITY_RIGHT - CANVAS_MARGIN,
          },
          belowStyle,
        ]}
      >
        <ActivityList style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** Pedido (transcrição ou digitação) e resposta, embaixo dos olhos. */
function PanelBottom() {
  const s = useHubby();
  const ready = useModelFile().status === "ready";

  // Terminou de baixar com o Hubby aberto: já carrega.
  useEffect(() => {
    if (ready) void startModel();
  }, [ready]);

  const reply = !s.thinking && !s.loading ? s.reply : null;
  // Campo e resposta vazios: o placeholder vira uma sugestão de pedido.
  const [suggestion, nextSuggestion] = useSuggestion(
    ready && !s.input && !s.reply && !s.thinking && !s.listening,
  );

  if (!ready) return <DownloadModel />;

  return (
    <View style={{ height: BOTTOM_BLOCK, gap: 8, justifyContent: "flex-end" }}>
      {s.listening ? (
        // Ouvindo: o fim da frase fica visível (corta o começo com "…").
        <Text
          numberOfLines={1}
          ellipsizeMode="head"
          style={{
            fontSize: 15,
            fontWeight: "600",
            color: s.input ? "#fff" : "rgba(255,255,255,0.35)",
            textAlign: "center",
            paddingVertical: 4,
          }}
        >
          {s.input || "Pode falar…"}
        </Text>
      ) : (
        <>
          <View>
          <TextInput
            inputAccessoryViewID={KEYBOARD_BAR}
            value={s.input}
            onChangeText={setInput}
            onSubmitEditing={() => void submit()}
            placeholder={suggestion ? "" : "Toque para digitar…"}
            placeholderTextColor="rgba(255,255,255,0.35)"
            // Aberto pela caixa de texto do item do deck: já entra digitando.
            autoFocus={s.typing}
            returnKeyType="send"
            submitBehavior="blurAndSubmit"
            editable={!s.thinking}
            numberOfLines={1}
            style={{
              fontFamily: fontByWeight["600"],
              fontSize: 15,
              color: "#fff",
              textAlign: "center",
              paddingVertical: 4,
            }}
          />
          {suggestion && !s.input && (
            <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "center" }}>
              <Marquee
                key={suggestion}
                text={`"${suggestion}"`}
                holdMs={SUGGESTION_MS}
                onEnd={nextSuggestion}
                style={{ fontSize: 15, fontWeight: "600", color: "rgba(255,255,255,0.35)" }}
              />
            </View>
          )}
          </View>
          {/* Logo acima do teclado, à direita: fecha o teclado. */}
          <InputAccessoryView
            nativeID={KEYBOARD_BAR}
            backgroundColor="transparent"
          >
            <View style={{ alignItems: "flex-end", padding: 8 }}>
              <Pressable
                onPress={Keyboard.dismiss}
                hitSlop={8}
                style={({ pressed }) => ({
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(0,0,0,0.6)",
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <SymbolView
                  name="keyboard.chevron.compact.down"
                  tintColor="#fff"
                  size={18}
                />
              </Pressable>
            </View>
          </InputAccessoryView>
        </>
      )}
      <View>
        <Text
          numberOfLines={2}
          style={[
            REPLY_TEXT,
            {
              color:
                s.outcome === "feliz" && !s.thinking
                  ? HUBBY_COLOR
                  : "rgba(255,255,255,0.7)",
              height: 36,
            },
          ]}
        >
          {s.thinking
            ? "Pensando…"
            : s.loading
              ? "Acordando…"
              : (s.reply ?? "")}
        </Text>
        {/* Mesma linha, sem limite e invisível: se passar de 2 linhas, o
            painel cresce e mostra a resposta inteira. */}
        {!!reply && (
          <Text
            pointerEvents="none"
            onTextLayout={(e) => {
              if (e.nativeEvent.lines.length > 2) showLongReply(reply);
            }}
            style={[
              REPLY_TEXT,
              { position: "absolute", top: 0, left: 0, right: 0, opacity: 0 },
            ]}
          >
            {reply}
          </Text>
        )}
      </View>
    </View>
  );
}

/**
 * Exemplos das intenções (com as listas de verdade), um por vez, trocando a
 * cada SUGGESTION_MS enquanto `active`. Pedidos mistos ficam de fora.
 */
function useSuggestion(active: boolean) {
  const pedidos = useMemo(
    () =>
      active
        ? getIntents().flatMap((i) =>
            i.examples.filter((e) => !e.outroPedido).map((e) => e.pedido),
          )
        : [],
    [active],
  );
  const [index, setIndex] = useState(() => Math.floor(Math.random() * 1000));
  // Avança quando o letreiro termina de mostrar a atual.
  const next = () => setIndex((i) => i + 1);
  return [pedidos.length ? pedidos[index % pedidos.length] : null, next] as const;
}

/** Primeira vez: o Hubby está "dormindo" até o modelo ser baixado. */
function DownloadModel() {
  const file = useModelFile();

  const ask = () =>
    Alert.alert(
      "Baixar o Hubby?",
      `O modelo tem ${formatBytes(MODEL_BYTES)} e fica só no aparelho. Melhor no Wi-Fi.`,
      [
        { text: "Agora não", style: "cancel" },
        { text: "Baixar", onPress: () => void downloadModel() },
      ],
    );

  if (file.status === "downloading") {
    return (
      <Text
        style={{
          color: "rgba(255,255,255,0.7)",
          fontSize: 13,
          textAlign: "center",
          paddingVertical: 12,
        }}
      >
        Baixando {Math.round(file.progress * 100)}%
      </Text>
    );
  }

  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      {!!file.error && (
        <Text
          numberOfLines={2}
          style={{ color: colors.mostarda, fontSize: 12, textAlign: "center" }}
        >
          {file.error}
        </Text>
      )}
      <Pressable
        onPress={ask}
        style={({ pressed }) => ({
          paddingHorizontal: 18,
          paddingVertical: 10,
          borderRadius: 999,
          backgroundColor: HUBBY_COLOR,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>
          Baixar o Hubby · {formatBytes(MODEL_BYTES)}
        </Text>
      </Pressable>
    </View>
  );
}
