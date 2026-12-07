import { initLlama, type LlamaContext, type NativeCompletionResult } from "llama.rn";
import { AppState } from "react-native";
import { tickHaptic } from "../../../../modules/touch-haptics";
import { modelUri } from "./model-files";

// Wrapper fino em volta do llama.rn. Um contexto por vez; carregado quando o
// Hubby abre e liberado quando fecha ou o app vai pro background (o iPhone 15
// tem 6 GB, não dá pra deixar ~1,3 GB presos à toa).

export type LoadInfo = {
  ms: number;
  gpu: boolean;
  reasonNoGPU: string;
};

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type CompleteOptions = {
  messages: ChatMessage[];
  /** JSON Schema da resposta: o llama.rn converte em gramática GBNF. */
  schema?: object;
  temperature?: number;
  topK?: number;
  topP?: number;
  presencePenalty?: number;
  maxTokens?: number;
  onToken?: (token: string) => void;
};

/** 4096 é escolha nossa (o prompt é pequeno). Se o iOS matar o app, reduzir aqui primeiro. */
const N_CTX = 4096;

/**
 * Enquanto o modelo carrega (até ~24 s na primeira leitura do arquivo), o
 * `tickHaptic` do scroll do touchpad bate nesse ritmo: dá pra sentir que está
 * "rodando". Constante nova: o touchpad não tem ritmo fixo (segue o dedo).
 */
const LOADING_TICK_MS = 160;

let context: LlamaContext | null = null;
let loading: Promise<LoadInfo> | null = null;
let lastLoad: LoadInfo | null = null;

export function isLoaded() {
  return context != null;
}

export function load(): Promise<LoadInfo> {
  if (context && lastLoad) return Promise.resolve(lastLoad);
  if (loading) return loading;

  const uri = modelUri();
  if (!uri) return Promise.reject(new Error("Modelo ainda não baixado."));

  const started = Date.now();
  const ticker = setInterval(tickHaptic, LOADING_TICK_MS);
  loading = initLlama({
    model: uri,
    n_ctx: N_CTX,
    n_gpu_layers: 99, // > 0 liga o Metal (README do llama.rn)
    use_mlock: true,
  })
    .then((ctx) => {
      context = ctx;
      lastLoad = { ms: Date.now() - started, gpu: ctx.gpu, reasonNoGPU: ctx.reasonNoGPU };
      console.log("[hubby] modelo carregado", lastLoad);
      return lastLoad;
    })
    .finally(() => {
      clearInterval(ticker);
      loading = null;
    });
  return loading;
}

export async function release() {
  if (loading) await loading.catch(() => {});
  const ctx = context;
  context = null;
  lastLoad = null;
  if (ctx) {
    await ctx.release();
    console.log("[hubby] modelo liberado");
  }
}

export async function complete(options: CompleteOptions): Promise<NativeCompletionResult> {
  await load();
  if (!context) throw new Error("Modelo não carregado.");

  const result = await context.completion(
    {
      messages: options.messages,
      // O llama.rn manda enable_thinking: true por padrão; o Hubby nunca pensa.
      enable_thinking: false,
      // Separa o bloco <think></think> (vazio) em reasoning_content; content fica limpo.
      reasoning_format: "auto",
      response_format: options.schema
        ? { type: "json_schema", json_schema: { strict: true, schema: options.schema } }
        : undefined,
      temperature: options.temperature ?? 0.2,
      top_k: options.topK ?? 20,
      top_p: options.topP ?? 1,
      penalty_present: options.presencePenalty ?? 0,
      n_predict: options.maxTokens ?? 256,
    },
    options.onToken ? (data) => options.onToken?.(data.token) : undefined,
  );
  console.log("[hubby] completion", result.timings);
  return result;
}

/** Texto da resposta sem o bloco de raciocínio (vazio no Hubby). */
export function answerText(result: NativeCompletionResult) {
  return (result.content || result.text).replace(/<think>[\s\S]*?<\/think>\s*/g, "").trim();
}

export async function stop() {
  await context?.stopCompletion();
}

// Libera a memória quando o app sai da frente.
AppState.addEventListener("change", (next) => {
  if (next === "background") release().catch(() => {});
});
