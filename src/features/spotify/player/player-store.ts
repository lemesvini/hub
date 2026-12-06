import { AppState, type NativeEventSubscription } from "react-native";
import * as api from "../api/player";
import { SpotifyApiError } from "../api/client";
import type { Device, PlaybackState } from "../api/types";
import { NotLoggedInError } from "../auth/session-store";

export type PlayerState = {
  /** loading só até a primeira resposta. */
  status: "loading" | "ready";
  /** null = nenhum aparelho tocando: a tela mostra a lista de aparelhos. */
  playback: PlaybackState | null;
  /** Date.now() em que `playback.progress_ms` valia o que vale, pra interpolar. */
  syncedAt: number;
  devices: Device[];
  /** Mensagem curta pro usuário; some sozinha. */
  error: string | null;
  needsLogin: boolean;
};

const POLL_MS = 1000;
// Depois de um comando, o Spotify demora um pouco pra refletir o novo estado.
const SETTLE_MS = 400;
const ERROR_MS = 3000;

const initial: PlayerState = {
  status: "loading",
  playback: null,
  syncedAt: 0,
  devices: [],
  error: null,
  needsLogin: false,
};

let state = initial;
const listeners = new Set<() => void>();

function setState(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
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

// ── Polling ──────────────────────────────────────────────────────────────
// A Web API não avisa mudanças: consulta /me/player a cada segundo, só com a
// tela do player aberta e o app em primeiro plano.

let polling = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let appState: NativeEventSubscription | null = null;

export function startPolling() {
  if (polling) return;
  polling = true;
  setState({ ...initial });
  appState = AppState.addEventListener("change", (status) => {
    if (status === "active") schedule(0);
    else clearTimer();
  });
  schedule(0);
}

export function stopPolling() {
  polling = false;
  clearTimer();
  appState?.remove();
  appState = null;
}

function clearTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function schedule(delay: number) {
  clearTimer();
  if (!polling) return;
  timer = setTimeout(tick, delay);
}

async function tick() {
  timer = null;
  let delay = POLL_MS;
  try {
    await sync();
  } catch (error) {
    if (error instanceof SpotifyApiError && error.retryAfterMs) delay = error.retryAfterMs;
    else report(error);
    if (error instanceof NotLoggedInError) return; // para até um novo login
  }
  if (!timer) schedule(delay);
}

async function sync() {
  const playback = await api.getPlaybackState();
  if (!polling) return;
  setState({ status: "ready", playback, syncedAt: Date.now(), needsLogin: false });

  // Nada tocando: a tela vira um seletor de aparelhos.
  if (!playback) setState({ devices: await api.getDevices() });
}

/** Sincroniza logo após um comando, sem esperar o próximo tick. */
function resync(delay = SETTLE_MS) {
  if (polling) schedule(delay);
}

// ── Erros ────────────────────────────────────────────────────────────────

let errorTimer: ReturnType<typeof setTimeout> | null = null;

function report(error: unknown) {
  if (error instanceof NotLoggedInError) {
    setState({ status: "ready", needsLogin: true, error: null });
    return;
  }
  setState({ error: messageFor(error) });
  if (errorTimer) clearTimeout(errorTimer);
  errorTimer = setTimeout(() => setState({ error: null }), ERROR_MS);
}

function messageFor(error: unknown) {
  if (error instanceof SpotifyApiError) {
    if (error.reason === "PREMIUM_REQUIRED") return "Precisa de Spotify Premium.";
    if (error.reason === "NO_ACTIVE_DEVICE" || error.status === 404) return "Nenhum aparelho ativo.";
    if (error.status === 403) return "O Spotify não deixou fazer isso agora.";
    return error.message;
  }
  if (error instanceof TypeError) return "Sem conexão.";
  return error instanceof Error ? error.message : "Algo deu errado.";
}

// ── Comandos ─────────────────────────────────────────────────────────────
// Cada um atualiza a tela na hora (otimista) e depois confere com o Spotify.

/** Progresso atual, contando o tempo desde a última sincronização. */
export function currentProgress(s: PlayerState = state, now = Date.now()) {
  const p = s.playback;
  if (!p?.item) return 0;
  const base = p.progress_ms ?? 0;
  const elapsed = p.is_playing ? now - s.syncedAt : 0;
  return Math.min(base + elapsed, p.item.duration_ms);
}

function patchPlayback(patch: Partial<PlaybackState>) {
  if (!state.playback) return;
  // Congela o progresso no instante do comando, pra barra não pular.
  setState({
    playback: { ...state.playback, progress_ms: currentProgress(), ...patch },
    syncedAt: Date.now(),
  });
}

async function run(command: () => Promise<unknown>, settle = SETTLE_MS) {
  try {
    await command();
  } catch (error) {
    report(error);
  }
  resync(settle);
}

export function togglePlay() {
  const playing = state.playback?.is_playing ?? false;
  patchPlayback({ is_playing: !playing });
  return run(() => (playing ? api.pause() : api.play()));
}

export function skipNext() {
  return run(api.next);
}

export function skipPrevious() {
  return run(api.previous);
}

export function seekTo(positionMs: number) {
  patchPlayback({ progress_ms: positionMs });
  return run(() => api.seek(positionMs));
}

export function refreshDevices() {
  return run(async () => setState({ devices: await api.getDevices() }), 0);
}

/** Toca no aparelho escolhido. Transferir leva mais tempo pra refletir. */
export function playOn(deviceId: string) {
  return run(() => api.transferPlayback(deviceId, true), 1000);
}
