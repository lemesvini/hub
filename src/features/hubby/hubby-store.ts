import * as Crypto from "expo-crypto";
import { useSyncExternalStore } from "react";
import { withSpring, withTiming } from "react-native-reanimated";
import { PUNCH_SPRING, SPRING } from "@/components/action-deck";
import {
  confusedHaptic,
  doneHaptic,
  powerOffHaptic,
  powerOnHaptic,
  selectHaptic,
} from "../../../modules/touch-haptics";
import { stopRadio } from "@/features/radio";
import { getRecorderState } from "@/features/voice-memos";
import {
  loadActivities,
  saveActivities,
  type Activity,
} from "./activity-storage";
import { emitEffect } from "./effects";
import { resetReaction } from "./reactions";
import { cancelVoice, startVoice, stopVoice } from "./voice";
import { getIntents } from "./intents/registry";
import type { AnswerResult } from "./intents/types";
import { interpret, warmup } from "./interpreter";
import { isLoaded, load, release } from "./model/llm";
import { getModelFileState } from "./model/model-files";
import { openProgress, powerGrow } from "./layout";

// Estado do Hubby fora do React (mesmo padrão do recorder-store / radio-store).

/** Tempo do painel voltando a ser o deck, antes de desmontar. */
export const CLOSE_MS = 260;

/** Resposta no painel grande; `resultados` vêm das perguntas (com link). */
export type Answer = { text: string; resultados?: AnswerResult[] };

export type Outcome = "neutro" | "feliz" | "confuso" | "erro";

type State = {
  open: boolean;
  closing: boolean;
  /** Microfone ligado (botão power crescido). */
  listening: boolean;
  /** "toque": para no 2º toque ou no silêncio. "segurar": para quando solta o botão. */
  listenMode: "toque" | "segurar";
  /** Carregando o modelo (ou aquecendo o prompt). */
  loading: boolean;
  thinking: boolean;
  /** Transcrição ou texto digitado. */
  input: string;
  /** Resumo da última ação ou mensagem pro usuário. */
  reply: string | null;
  /**
   * Resposta longa demais pras 2 linhas do painel: o painel cresce até o
   * tamanho do deck e mostra ela rolando. Some na próxima resposta, no
   * microfone ou no X.
   */
  answer: Answer | null;
  outcome: Outcome;
  activities: Activity[];
  /** Aberto pela caixa de texto do item do deck: o campo já abre com o teclado. */
  typing: boolean;
};

let state: State = {
  open: false,
  closing: false,
  listening: false,
  listenMode: "toque",
  loading: false,
  thinking: false,
  input: "",
  reply: null,
  answer: null,
  outcome: "neutro",
  activities: loadActivities(),
  typing: false,
};
const listeners = new Set<() => void>();
let closeTimer: ReturnType<typeof setTimeout> | null = null;
/** Resposta longa fechada no X: medir de novo não reabre a mesma. */
let dismissedAnswer: string | null = null;

function set(patch: Partial<State>) {
  // Resposta nova: volta ao painel normal até o painel medir que ela não cabe
  // (a não ser que já venha com o painel grande, numa pergunta).
  if ("reply" in patch && patch.reply !== state.reply && !("answer" in patch)) {
    patch = { ...patch, answer: null };
    dismissedAnswer = null;
  }
  // Microfone: a resposta longa fecha e o painel volta ao tamanho de sempre.
  if (patch.listening === true) patch = { ...patch, answer: null };
  state = { ...state, ...patch };
  if (patch.activities) saveActivities(state.activities);
  if ("listening" in patch)
    powerGrow.value = withSpring(state.listening ? 1 : 0, PUNCH_SPRING);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * O painel mediu a resposta e ela passa das 2 linhas: abre o painel grande.
 * Só vale pra resposta atual e fora do microfone.
 */
export function showLongReply(text: string) {
  if (state.reply !== text || state.answer || state.listening || state.thinking) return;
  if (dismissedAnswer === text) return;
  set({ answer: { text } });
}

/** Fecha a resposta longa: o painel volta ao tamanho de sempre. */
export function closeAnswer() {
  dismissedAnswer = state.answer?.text ?? null;
  set({ answer: null });
}

export function useHubby() {
  return useSyncExternalStore(subscribe, () => state);
}

/** Ouvindo com o botão segurado (fora do React, pros gestos). */
export function isHoldListening() {
  return state.listening && state.listenMode === "segurar";
}

const modelReady = () => getModelFileState().status === "ready";

// ── Abrir e fechar ───────────────────────────────────────

function show() {
  if (closeTimer) clearTimeout(closeTimer);
  closeTimer = null;
  set({ open: true, closing: false });
  openProgress.value = withSpring(1, SPRING);
  void startModel();
}

/** Abre sem ouvir (item do deck): ver atividades e digitar. `typing` já abre o teclado. */
export function openHubby(options?: { typing?: boolean }) {
  if (state.open && !state.closing) return;
  set({ typing: !!options?.typing });
  show();
}

/** ↑ no touchpad: fecha (cancela se estiver ouvindo) e solta o modelo. */
export function closeHubby(then?: () => void) {
  if (!state.open || state.closing) return;
  if (state.listening) void cancelVoice();
  set({ closing: true, listening: false });
  resetReaction();
  openProgress.value = withTiming(0, { duration: CLOSE_MS });
  closeTimer = setTimeout(() => {
    closeTimer = null;
    set({
      open: false,
      closing: false,
      input: "",
      reply: null,
      outcome: "neutro",
      typing: false,
    });
    void release();
    then?.();
  }, CLOSE_MS);
}

// ── Ouvir ────────────────────────────────────────────────

/** Liga o microfone. O modelo carrega em paralelo (a transcrição não depende dele). */
function startListening(mode: State["listenMode"]) {
  if (state.listening) {
    set({ listenMode: mode });
    return;
  }
  if (!modelReady()) {
    confusedHaptic(); // abre "dormindo", com o botão de baixar
    return;
  }
  // Uma sessão de áudio por vez: nada de ouvir com o gravador dos memos ativo.
  if (getRecorderState().status !== "idle") {
    confusedHaptic();
    return;
  }
  stopRadio();
  set({
    listening: true,
    listenMode: mode,
    input: "",
    reply: null,
    outcome: "neutro",
  });
  startVoice({
    onTranscript: (text) => {
      if (state.listening) set({ input: text });
    },
    onSilence: () => {
      if (state.listening && state.listenMode === "toque")
        void finishListening();
    },
  }).catch((e) => {
    if (!state.listening) return;
    set({
      listening: false,
      outcome: "erro",
      reply: e instanceof Error ? e.message : "Microfone não ligou.",
    });
    confusedHaptic();
  });
}

/** Desliga o microfone e manda o que ouviu (ou o que foi digitado). */
async function finishListening() {
  if (!state.listening) return;
  powerOffHaptic();
  set({ listening: false });
  let heard = "";
  try {
    heard = (await stopVoice()).trim();
  } catch (e) {
    console.warn("[hubby] parar microfone:", e);
  }
  const text = heard || state.input.trim();
  if (heard) set({ input: heard });
  if (text) void submit(text);
}

/**
 * Toque no botão power. Fechado: abre e já ouve (ou abre "dormindo" se o
 * modelo não foi baixado). Ouvindo: para e manda. Aberto sem ouvir: ouve.
 */
export function pressPower() {
  if (state.listening) {
    void finishListening();
    return;
  }
  powerOnHaptic();
  if (!state.open || state.closing) show();
  startListening("toque");
}

/** Segurou o botão power: abre (acordando) e ouve enquanto estiver apertado. */
export function holdPower() {
  if (!state.listening) powerOnHaptic();
  if (!state.open || state.closing) show();
  startListening("segurar");
}

/** Soltou o botão power depois de segurar: para e manda. */
export function releasePower() {
  if (state.listening && state.listenMode === "segurar") void finishListening();
}

/** Soltou depois de arrastar pra esquerda: descarta o que ouviu, sem mandar. */
export function cancelPower() {
  if (!state.listening) return;
  powerOffHaptic();
  set({ listening: false, input: "", reply: "Cancelado.", outcome: "neutro" });
  void cancelVoice();
}

// ── Modelo ───────────────────────────────────────────────

/** Carrega e aquece em paralelo com a fala: quando o pedido chega, já está pronto. */
export async function startModel() {
  if (!modelReady() || isLoaded() || state.loading) return;
  set({ loading: true });
  try {
    await load();
    await warmup();
  } catch (e) {
    console.warn("[hubby] modelo:", e);
    set({ outcome: "erro", reply: "Não consegui carregar o modelo." });
  } finally {
    set({ loading: false });
  }
}

// ── Pedido ───────────────────────────────────────────────

export function setInput(input: string) {
  set({ input });
}

function addActivity(activity: Omit<Activity, "id" | "at">) {
  set({
    activities: [
      { id: Crypto.randomUUID(), at: Date.now(), ...activity },
      ...state.activities,
    ],
  });
}

function greeting(agora = new Date()) {
  const h = agora.getHours();
  const oi = h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite";
  return `${oi}! Em que posso ajudar?`;
}

/** Monta a partir das intenções: cresce sozinho quando entra intenção nova. */
function helpReply() {
  const intents = getIntents();
  const coisas = intents.flatMap((i) => (i.ajuda ? [i.ajuda] : []));
  if (!coisas.length) return "Crie uma lista primeiro e eu anoto coisas nela pra você.";
  const lista =
    coisas.length === 1
      ? coisas[0]
      : `${coisas.slice(0, -1).join(", ")} e ${coisas[coisas.length - 1]}`;
  const exemplo = intents.map((i) => i.examples[0]?.pedido).filter(Boolean);
  const tenta = exemplo.length
    ? ` Tenta: "${exemplo[Math.floor(Math.random() * exemplo.length)]}".`
    : "";
  return `Sei ${lista}.${tenta}`;
}

export async function submit(raw = state.input) {
  const texto = raw.trim();
  if (!texto || state.thinking) return;
  if (!modelReady()) {
    set({ outcome: "confuso", reply: "Primeiro preciso baixar o modelo." });
    confusedHaptic();
    return;
  }
  // Digitou e enviou com o microfone ligado: o texto digitado vale.
  if (state.listening) {
    set({ listening: false });
    void cancelVoice();
  }
  set({ thinking: true, reply: null, outcome: "neutro" });

  try {
    const r = await interpret(texto);
    if (r.tipo === "acao") {
      try {
        const result = await r.intent.run(r.args);
        const resumo = r.outroPedido
          ? `${result.resumo}. O resto, me peça de novo.`
          : result.resumo;
        addActivity({
          texto,
          resumo: result.resumo,
          intent: r.intent.name,
          status: "feito",
          link: result.link,
          desfazer: result.desfazer,
        });
        set({
          outcome: "feliz",
          reply: resumo,
          input: "",
          ...(result.resposta
            ? { answer: { text: result.resposta.texto, resultados: result.resposta.resultados } }
            : {}),
        });
        doneHaptic();
        emitEffect("feliz");
        // Abre algo no lugar do deck: o Hubby sai primeiro.
        if (result.depois) closeHubby(result.depois);
      } catch (e) {
        const resumo = e instanceof Error ? e.message : "Deu erro.";
        addActivity({ texto, resumo, intent: r.intent.name, status: "erro" });
        set({ outcome: "erro", reply: resumo });
        confusedHaptic();
        emitEffect("triste");
      }
      return;
    }
    if (r.tipo === "conversa" && r.assunto !== "outro") {
      const feliz = r.assunto === "cumprimento";
      set({
        outcome: feliz ? "feliz" : "neutro",
        reply: feliz ? greeting() : helpReply(),
        input: "",
      });
      selectHaptic();
      if (feliz) emitEffect("feliz");
      return;
    }
    // Conversa de verdade chega na Etapa 6.
    const reply =
      r.tipo === "conversa"
        ? "Ainda não sei conversar sobre isso."
        : r.tipo === "desconhecido"
          ? "Ainda não sei fazer isso."
          : (r.paraUsuario ?? "Não entendi.");
    set({ outcome: "confuso", reply });
    confusedHaptic();
    emitEffect("triste");
  } catch (e) {
    console.warn("[hubby] pedido:", e);
    set({ outcome: "erro", reply: "Deu erro. Tenta de novo?" });
    confusedHaptic();
    emitEffect("triste");
  } finally {
    set({ thinking: false });
  }
}

// ── Atividades ───────────────────────────────────────────

/** Desfaz qualquer atividade feita (Proposta 11). */
export async function undoActivity(id: string) {
  const activity = state.activities.find((a) => a.id === id);
  if (!activity || activity.status !== "feito") return;
  const intent = getIntents().find((i) => i.name === activity.intent);
  try {
    await intent?.desfazer?.(activity.desfazer);
    set({
      activities: state.activities.map((a) =>
        a.id === id ? { ...a, status: "desfeito" } : a,
      ),
    });
    selectHaptic();
  } catch (e) {
    console.warn("[hubby] desfazer:", e);
    confusedHaptic();
  }
}

/** Nomes das intenções que sabem desfazer. Montar uma vez por render, não por linha. */
export function undoableIntents() {
  return new Set(
    getIntents()
      .filter((i) => i.desfazer)
      .map((i) => i.name),
  );
}
