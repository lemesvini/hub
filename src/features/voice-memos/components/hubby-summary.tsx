import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { HubbyFace, type Mood } from "../../hubby/components/hubby-face";
import { answerText, complete, load } from "../../hubby/model/llm";
import { downloadModel, useModelFile } from "../../hubby/model/model-files";
import { setSummary as saveSummary } from "../storage/db";
import type { VoiceMemo } from "../types";

// O contexto do modelo é 4096 tokens: corta a transcrição pra sobrar espaço.
const MAX_CHARS = 8000;

async function summarize(transcript: string) {
  await load();
  const result = await complete({
    messages: [
      {
        role: "system",
        content:
          "Você é o Hubby. Resuma a transcrição em português, em 2 a 4 frases curtas, só com o que foi dito. Sem introdução.",
      },
      { role: "user", content: transcript.slice(0, MAX_CHARS) },
    ],
    temperature: 0.3,
    maxTokens: 200,
  });
  const text = answerText(result).trim();
  if (!text) throw new Error("Resposta vazia.");
  return text;
}

/** Bloco preto com o rosto do Hubby: resume a transcrição só quando pedem. */
export function HubbySummary({ memo }: { memo: VoiceMemo }) {
  // Memo sem o texto salvo, mas com palavras: monta a partir delas.
  const transcript = memo.transcript.trim() || memo.words.map((w) => w.text).join(" ");
  const model = useModelFile();
  const ready = model.status === "ready";
  const downloading = model.status === "downloading";
  const [summary, setSummary] = useState<string | null>(memo.summary);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  async function run() {
    setState("loading");
    try {
      const text = await summarize(transcript);
      setSummary(text);
      await saveSummary(memo.id, text);
      setState("idle");
    } catch (error) {
      console.warn("[voice-memos] resumo:", error);
      setState("error");
    }
  }

  const mood: Mood = state === "loading"
      ? "pensando"
      : state === "error"
        ? "confuso"
        : summary
          ? "feliz"
          : "neutro";

  return (
    <View style={{ backgroundColor: colors.tinta, borderRadius: 20, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text style={{ color: colors.papel, fontSize: 14, flex: 1 }}>Resumo do Hubby</Text>
        {transcript && !downloading && state !== "loading" && (
          <Pressable
            onPress={ready ? run : () => void downloadModel()}
            style={{ backgroundColor: colors.laranja, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Text style={{ color: colors.tinta, fontSize: 12 }}>{!ready ? "Baixar Hubby" : summary ? "Refazer" : "Resumir"}</Text>
          </Pressable>
        )}
        <View style={{ width: 40, height: 28, alignItems: "center", justifyContent: "center" }}>
          <View style={{ transform: [{ scale: 0.55 }] }}>
            <HubbyFace mood={mood} />
          </View>
        </View>
      </View>
      {(summary || state !== "idle" || !ready || !transcript) && (
        <Text style={{ color: colors.papel, fontSize: 13, lineHeight: 20, opacity: summary ? 1 : 0.6 }}>
          {!transcript
            ? "Sem transcrição pra resumir."
            : downloading
              ? `Baixando o Hubby… ${Math.round(model.progress * 100)}%`
              : !ready
                ? model.error ?? "Baixe o Hubby pra resumir (fica no aparelho)."
            : state === "loading"
              ? "Lendo…"
              : state === "error"
                ? "Não consegui resumir agora."
                : summary}
        </Text>
      )}
    </View>
  );
}
