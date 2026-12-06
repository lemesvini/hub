import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { formatDuration } from "../format";
import { useRecorder } from "../recorder/use-recorder";
import type { RecorderStatus } from "../types";
import { Soundwave } from "./soundwave";

const LABELS: Record<RecorderStatus, string> = {
  idle: "",
  preparing: "Preparando",
  recording: "Gravando",
  paused: "Pausado",
  saving: "Salvando",
  saved: "Salvo",
  error: "Erro",
};

/**
 * Ocupa o lugar do ActionDeck durante a gravação, com o mesmo formato. Não
 * tem botões: pausar e salvar ficam no RecorderTouchpad.
 */
export function RecorderPanel({ style }: { style?: StyleProp<ViewStyle> }) {
  const { status, durationMs, transcript, transcriptError, error } = useRecorder();

  return (
    <View
      style={[
        {
          backgroundColor: "#000",
          borderRadius: 50,
          overflow: "hidden",
          paddingHorizontal: 32,
          paddingVertical: 36,
        },
        style,
      ]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <RecordingDot status={status} />
          <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>{LABELS[status]}</Text>
        </View>
        <Text style={{ color: "#fff", fontSize: 14, fontVariant: ["tabular-nums"] }}>
          {formatDuration(durationMs)}
        </Text>
      </View>

      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        {status === "saved" ? (
          <Feedback icon="checkmark.circle.fill" color={colors.laranja} text="Memo salvo" />
        ) : status === "error" ? (
          <Feedback icon="exclamationmark.triangle.fill" color={colors.mostarda} text={error ?? "Algo deu errado"} />
        ) : (
          <Soundwave dimmed={status !== "recording"} style={{ alignSelf: "stretch" }} />
        )}
      </View>

      {/* Altura fixa de 3 linhas pra onda não pular quando o texto cresce. */}
      <Text
        numberOfLines={TRANSCRIPT_LINES}
        style={{
          color: "#fff",
          opacity: transcript ? 0.85 : 0.35,
          fontSize: 15,
          lineHeight: TRANSCRIPT_LINE_HEIGHT,
          height: TRANSCRIPT_LINES * TRANSCRIPT_LINE_HEIGHT,
        }}>
        {transcript
          ? tail(transcript)
          : status === "preparing"
            ? "Preparando o microfone…"
            : transcriptError
              ? `Sem transcrição ao vivo: ${transcriptError}`
              : "Fale algo…"}
      </Text>
    </View>
  );
}

const TRANSCRIPT_LINES = 3;
const TRANSCRIPT_LINE_HEIGHT = 22;
// Quanto cabe nas 3 linhas com a Unbounded (que é larga) a 15pt.
const TRANSCRIPT_TAIL = 80;

/** Fim do texto, cortado numa palavra: o que acabou de ser dito fica visível. */
function tail(text: string) {
  if (text.length <= TRANSCRIPT_TAIL) return text;
  const cut = text.slice(-TRANSCRIPT_TAIL);
  const space = cut.indexOf(" ");
  return "…" + (space >= 0 ? cut.slice(space + 1) : cut);
}

function RecordingDot({ status }: { status: RecorderStatus }) {
  const recording = status === "recording";
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (recording) {
      opacity.value = withRepeat(withTiming(0.25, { duration: 700 }), -1, true);
    } else {
      cancelAnimation(opacity);
      opacity.value = withTiming(1, { duration: 150 });
    }
  }, [recording, opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const color = status === "paused" || status === "preparing" ? colors.tinta2 : colors.laranja;

  return (
    <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }, animated]} />
  );
}

function Feedback({ icon, color, text }: { icon: "checkmark.circle.fill" | "exclamationmark.triangle.fill"; color: string; text: string }) {
  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      <SymbolView name={icon} size={64} weight="medium" tintColor={color} />
      <Text style={{ color: "#fff", fontSize: 18, fontWeight: "600", textAlign: "center" }}>{text}</Text>
    </View>
  );
}
