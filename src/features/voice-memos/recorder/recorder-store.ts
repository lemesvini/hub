import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Alert, Linking } from "react-native";
import VoiceRecorder from "../../../../modules/voice-recorder";
import { enqueueDiarization } from "../diarization/diarization-queue";
import { insertMemo } from "../storage/db";
import { audioFile, ensureMemosDir } from "../storage/files";
import type { RecorderStatus } from "../types";
import { pushLevels, resetLevels } from "./animated-values";

export type RecorderState = {
  status: RecorderStatus;
  /** Duração gravada; atualiza uma vez por segundo. */
  durationMs: number;
  transcript: string;
  /** Por que não há transcrição ao vivo; a gravação segue só com o áudio. */
  transcriptError: string | null;
  error: string | null;
};

const LOCALE = "pt-BR";
// Quanto tempo a confirmação (ou o erro) fica no painel antes de voltar pro deck.
const SAVED_MS = 1600;
const ERROR_MS = 2500;

const initial: RecorderState = {
  status: "idle",
  durationMs: 0,
  transcript: "",
  transcriptError: null,
  error: null,
};

// Estado fora do React: o item do deck chama startRecording() direto no onPress.
let state = initial;
const listeners = new Set<() => void>();

const KEEP_AWAKE_TAG = "voice-memos";

function isActive(status: RecorderStatus) {
  return status === "preparing" || status === "recording" || status === "paused" || status === "saving";
}

function setState(patch: Partial<RecorderState>) {
  const wasActive = isActive(state.status);
  state = { ...state, ...patch };
  // Tela sempre acesa durante a gravação (pausada também). No store, e não no
  // painel, pra valer em qualquer tela do app.
  const active = isActive(state.status);
  if (active !== wasActive) {
    (active ? activateKeepAwakeAsync(KEEP_AWAKE_TAG) : deactivateKeepAwake(KEEP_AWAKE_TAG)).catch(() => {});
  }
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot() {
  return state;
}

type Subscription = ReturnType<typeof VoiceRecorder.addListener>;

let current: { id: string; audioFile: string; createdAt: number } | null = null;
let subscriptions: Subscription[] = [];
let resetTimer: ReturnType<typeof setTimeout> | null = null;

function listen() {
  subscriptions = [
    VoiceRecorder.addListener("onLevel", ({ levels, durationMs }) => {
      pushLevels(levels);
      // Só re-renderiza quando muda o segundo.
      if (Math.floor(durationMs / 1000) !== Math.floor(state.durationMs / 1000)) {
        setState({ durationMs });
      }
    }),
    VoiceRecorder.addListener("onTranscript", ({ text }) => setState({ transcript: text })),
    VoiceRecorder.addListener("onTranscriptError", ({ message }) => {
      console.warn("[voice-memos] transcrição parou:", message);
      setState({ transcriptError: message });
    }),
    VoiceRecorder.addListener("onInterrupt", () => {
      if (state.status === "recording") setState({ status: "paused" });
    }),
  ];
}

function unlisten() {
  for (const subscription of subscriptions) subscription.remove();
  subscriptions = [];
}

function backToIdleIn(ms: number) {
  resetTimer = setTimeout(() => {
    resetTimer = null;
    resetLevels();
    setState(initial);
  }, ms);
}

function fail(error: unknown) {
  unlisten();
  current = null;
  console.warn("[voice-memos]", error);
  setState({ status: "error", error: error instanceof Error ? error.message : String(error) });
  backToIdleIn(ERROR_MS);
}

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Confere microfone e reconhecimento de fala (pede na primeira vez) e mostra
 * o resultado num alerta. Se faltar algo, oferece abrir os Ajustes.
 */
export async function checkPermissions() {
  try {
    const { microphone, speech } = await VoiceRecorder.requestPermissions();
    if (microphone && speech) {
      Alert.alert("Tudo certo", "Microfone e transcrição liberados.");
      return;
    }
    const missing = [!microphone && "microfone", !speech && "reconhecimento de fala"].filter(Boolean);
    Alert.alert(
      "Falta permissão",
      `Sem acesso a ${missing.join(" e ")}. ${
        microphone ? "Dá pra gravar, mas sem transcrição." : "Sem microfone não dá pra gravar."
      }`,
      [
        { text: "Agora não", style: "cancel" },
        { text: "Abrir Ajustes", onPress: () => void Linking.openSettings() },
      ],
    );
  } catch (error) {
    Alert.alert("Erro ao checar permissões", error instanceof Error ? error.message : String(error));
  }
}

export async function startRecording() {
  if (state.status !== "idle" || resetTimer) return;
  resetLevels();
  setState({ ...initial, status: "preparing" });

  try {
    const { microphone } = await VoiceRecorder.requestPermissions();
    if (!microphone) throw new Error("Sem acesso ao microfone. Libere em Ajustes.");

    ensureMemosDir();
    const id = newId();
    current = { id, audioFile: `${id}.m4a`, createdAt: Date.now() };
    listen();
    const { transcriptionError } = await VoiceRecorder.start(audioFile(current.audioFile).uri, LOCALE);
    if (transcriptionError) console.warn("[voice-memos] sem transcrição:", transcriptionError);
    setState({ status: "recording", transcriptError: transcriptionError ?? null });
  } catch (error) {
    fail(error);
  }
}

export function togglePause() {
  try {
    if (state.status === "recording") {
      VoiceRecorder.pause();
      setState({ status: "paused" });
    } else if (state.status === "paused") {
      VoiceRecorder.resume();
      setState({ status: "recording" });
    }
  } catch (error) {
    // Ex.: retomar no meio de uma ligação. Continua pausado.
    console.warn("[voice-memos]", error);
  }
}

export async function saveRecording() {
  const memo = current;
  if (!memo || (state.status !== "recording" && state.status !== "paused")) return;
  setState({ status: "saving" });

  try {
    const result = await VoiceRecorder.stop();
    unlisten();
    // A transcrição final sai do finalize; se vier vazia, fica a do ao vivo.
    const transcript = result.transcript || state.transcript;
    const diarization = await insertMemo({
      id: memo.id,
      createdAt: memo.createdAt,
      durationMs: result.durationMs,
      audioFile: memo.audioFile,
      transcript,
      words: result.words,
    });
    current = null;
    setState({ status: "saved", durationMs: result.durationMs, transcript });
    // Em segundo plano: não segura o "salvo".
    if (diarization === "pending") enqueueDiarization(memo.id);
    backToIdleIn(SAVED_MS);
  } catch (error) {
    fail(error);
  }
}
