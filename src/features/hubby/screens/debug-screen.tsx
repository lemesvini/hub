import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { runDateCases, type DateCaseResult } from "../intents/dates.cases";
import { interpret, warmup } from "../interpreter";
import { startOnboarding } from "../onboarding";
import { answerText, complete, isLoaded, load, release, type LoadInfo } from "../model/llm";
import { TEST_PHRASES, runTestPhrases, type PhraseResult } from "../test-phrases";
import {
  MODEL_BYTES,
  MODEL_FILE,
  cancelDownload,
  deleteModel,
  downloadModel,
  formatBytes,
  useModelFile,
} from "../model/model-files";

type RunInfo = {
  text: string;
  totalMs: number;
  promptTokens: number;
  prefillMs: number;
  prefillPerSec: number;
  tokens: number;
  tokensPerSec: number;
};

/** Só em desenvolvimento: baixar/carregar o modelo e medir tempos no aparelho. */
export function HubbyDebugScreen() {
  const insets = useSafeAreaInsets();
  const file = useModelFile();
  const [loadInfo, setLoadInfo] = useState<LoadInfo | null>(null);
  const [loaded, setLoaded] = useState(isLoaded());
  const [busy, setBusy] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("oi");
  const [run, setRun] = useState<RunInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [interpretation, setInterpretation] = useState<string | null>(null);
  const [phrases, setPhrases] = useState<PhraseResult[]>([]);
  const [dates, setDates] = useState<DateCaseResult[] | null>(null);

  if (!__DEV__) return <Redirect href="/" />;

  const guard = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const askDownload = () =>
    Alert.alert("Baixar o modelo?", `${MODEL_FILE}\n${formatBytes(MODEL_BYTES)}. Melhor no Wi-Fi.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Baixar", onPress: () => void downloadModel() },
    ]);

  const onLoad = () =>
    guard("Carregando…", async () => {
      setLoadInfo(await load());
      setLoaded(true);
    });

  const onRelease = () =>
    guard("Liberando…", async () => {
      await release();
      setLoaded(false);
      setLoadInfo(null);
    });

  const onSend = () =>
    guard("Gerando…", async () => {
      setRun(null);
      const started = Date.now();
      const result = await complete({
        messages: [
          { role: "system", content: "Você é o Hubby, um assistente que responde em português do Brasil, curto." },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        maxTokens: 128,
      });
      setLoaded(true);
      const t = result.timings;
      setRun({
        text: answerText(result),
        totalMs: Date.now() - started,
        promptTokens: t.prompt_n,
        prefillMs: t.prompt_ms,
        prefillPerSec: t.prompt_per_second,
        tokens: t.predicted_n,
        tokensPerSec: t.predicted_per_second,
      });
    });

  const onInterpret = () =>
    guard("Interpretando…", async () => {
      setInterpretation(null);
      const r = await interpret(prompt);
      setLoaded(true);
      const head = r.tipo === "acao" ? `${r.intent.name}${r.outroPedido ? " + outro pedido" : ""}` : r.tipo;
      const extra = r.tipo === "erro" ? `\n${r.mensagem}` : "";
      setInterpretation(`${head} · ${r.ms} ms${extra}\n${r.raw}`);
    });

  const onRunPhrases = () =>
    guard("Rodando frases…", async () => {
      setPhrases([]);
      await load();
      setLoaded(true);
      await warmup(); // como no uso real: aquece enquanto a pessoa fala
      await runTestPhrases((r) => setPhrases((prev) => [...prev, r]));
    });

  const tested = phrases.filter((p) => p.skipped == null);
  const passed = tested.filter((p) => p.ok).length;
  const times = tested.map((p) => p.ms ?? 0).filter((ms) => ms > 0);
  const avgMs = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  const maxMs = times.length ? Math.max(...times) : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 24 }}
      keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Hubby · debug" />

      <Section title="Onboarding">
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            label="Rever"
            onPress={() => {
              router.back();
              void startOnboarding({ force: true });
            }}
          />
        </View>
      </Section>

      <Section title="Modelo">
        <Line label="Arquivo" value={MODEL_FILE} />
        <Line label="Tamanho" value={formatBytes(MODEL_BYTES)} />
        <Line
          label="Status"
          value={file.status === "downloading" ? `baixando ${Math.round(file.progress * 100)}%` : file.status}
        />
        {!!file.error && <Text style={{ color: colors.laranja, fontSize: 12 }}>{file.error}</Text>}
        <Row>
          {file.status === "downloading" ? (
            <Button label="Cancelar" onPress={cancelDownload} />
          ) : file.status === "ready" ? (
            <Button
              label="Apagar"
              onPress={() =>
                void guard("Apagando…", async () => {
                  await release();
                  setLoaded(false);
                  setLoadInfo(null);
                  deleteModel();
                })
              }
            />
          ) : (
            <Button label="Baixar" onPress={askDownload} />
          )}
        </Row>
      </Section>

      <Section title="Contexto">
        <Line label="Carregado" value={loaded ? "sim" : "não"} />
        {loadInfo && (
          <>
            <Line label="Carga" value={`${(loadInfo.ms / 1000).toFixed(1)} s`} />
            <Line label="GPU (Metal)" value={loadInfo.gpu ? "sim" : `não — ${loadInfo.reasonNoGPU || "?"}`} />
          </>
        )}
        <Row>
          <Button label="Carregar" onPress={onLoad} disabled={file.status !== "ready" || loaded} />
          <Button label="Liberar" onPress={onRelease} disabled={!loaded} />
        </Row>
      </Section>

      <Section title="Prompt">
        <TextInput
          value={prompt}
          onChangeText={setPrompt}
          multiline
          placeholder="Digite algo…"
          placeholderTextColor={colors.tinta3}
          style={{
            fontFamily: fontByWeight["400"],
            fontSize: 15,
            color: colors.tinta,
            backgroundColor: "#fff",
            borderRadius: 12,
            padding: 14,
            minHeight: 60,
          }}
        />
        <Row>
          <Button label="Enviar" onPress={onSend} disabled={file.status !== "ready" || !prompt.trim()} />
          <Button label="Interpretar" onPress={onInterpret} disabled={file.status !== "ready" || !prompt.trim()} />
        </Row>
        {!!interpretation && (
          <Text style={{ color: colors.tinta, fontSize: 12, lineHeight: 18 }}>{interpretation}</Text>
        )}
        {run && (
          <View style={{ gap: 6 }}>
            <Text style={{ color: colors.tinta, fontSize: 15, lineHeight: 22 }}>{run.text}</Text>
            <Line label="Total" value={`${run.totalMs} ms`} />
            <Line label="Prefill" value={`${run.promptTokens} tok · ${Math.round(run.prefillMs)} ms · ${run.prefillPerSec.toFixed(0)} tok/s`} />
            <Line label="Geração" value={`${run.tokens} tok · ${run.tokensPerSec.toFixed(1)} tok/s`} />
          </View>
        )}
      </Section>

      <Section title="Frases de teste">
        <Row>
          <Button label="Rodar todas" onPress={onRunPhrases} disabled={file.status !== "ready" || !!busy} />
        </Row>
        {phrases.length > 0 && (
          <>
            <Line label="Progresso" value={`${phrases.length}/${TEST_PHRASES.length}`} />
            <Line
              label="Acerto"
              value={`${passed}/${tested.length} (${tested.length ? Math.round((passed / tested.length) * 100) : 0}%) · meta 90%`}
            />
            <Line label="Tempo" value={`média ${avgMs} ms · máx ${maxMs} ms · meta 3000`} />
            {phrases.map((p) => (
              <View key={p.frase} style={{ gap: 2 }}>
                <Text style={{ color: p.skipped != null ? colors.tinta3 : p.ok ? colors.verde : colors.laranja, fontSize: 12 }}>
                  {p.skipped != null ? `— etapa ${p.skipped}` : p.ok ? "✓" : "✗"} {p.frase}
                  {p.ms ? ` · ${p.ms} ms` : ""}
                </Text>
                {!p.ok && p.skipped == null && !!p.obtido && (
                  <Text style={{ color: colors.tinta2, fontSize: 11 }}>{p.obtido}</Text>
                )}
              </View>
            ))}
          </>
        )}
      </Section>

      <Section title="Datas">
        <Row>
          <Button label="Rodar casos" onPress={() => setDates(runDateCases())} />
        </Row>
        {dates && (
          <>
            <Line label="Acerto" value={`${dates.filter((d) => d.ok).length}/${dates.length}`} />
            {dates
              .filter((d) => !d.ok)
              .map((d) => (
                <Text key={d.nome} style={{ color: colors.laranja, fontSize: 12 }}>
                  ✗ {d.nome}: esperado {d.esperado ?? "null"}, veio {d.obtido ?? "null"}
                </Text>
              ))}
          </>
        )}
      </Section>

      {!!busy && <Text style={{ color: colors.tinta2, fontSize: 13 }}>{busy}</Text>}
      {!!error && <Text style={{ color: colors.laranja, fontSize: 13 }}>{error}</Text>}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.tinta, fontSize: 18, fontWeight: "700" }}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ color: colors.tinta2, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.tinta, fontSize: 13, flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: colors.tinta,
        opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
      })}>
      <Text style={{ color: colors.papel, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
