import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import { cancelAnimation, withSpring } from "react-native-reanimated";
import { countClick, topStations } from "./api/radio-browser";
import type { DialStation, Station } from "./api/types";
import { dialFrequency, PX_PER_MHZ } from "./dial/dial-position";
import { buildDial, FM_MAX, FM_MIN, formatFrequency, frequencyOf } from "./dial/frequency";
import { loadDial, loadLastTuned, markSeeded, saveDial, saveLastTuned, wasSeeded } from "./storage";

export type RadioStatus = "off" | "tuning" | "playing" | "paused" | "error";

/** Enquanto o dedo arrasta o dial: frequência sob a agulha e a estação travada nela (null = entre estações). */
export type ScanState = { frequency: number; station: DialStation | null };

export type RadioState = {
  /** O painel do rádio está no lugar do deck. */
  open: boolean;
  /** Estações salvas, em ordem de frequência. */
  dial: DialStation[];
  /** Sintonizada agora. Pode estar fora do dial (tocada direto da busca). */
  current: DialStation | null;
  status: RadioStatus;
  error: string | null;
  /** Buscando as mais ouvidas pra preencher o dial vazio. */
  loadingDial: boolean;
  scan: ScanState | null;
};

// Trocar de estação só abre o stream depois de o dial parar nela por esse
// tempo: varrer o dial não dispara um stream por estação.
const TUNE_DELAY_MS = 450;
// A agulha "trava" numa estação a até essa distância.
const LOCK_MHZ = 0.15;
// Ao soltar, o dial segue andando como se fosse por esse tempo na velocidade do dedo.
const FLING_S = 0.15;
// Swipe curto e rápido que não chegou em outra estação vai pra vizinha, como no deck.
const MIN_SWIPE_DISTANCE = 40;
const MIN_SWIPE_VELOCITY = 500;
// Mesma mola do carrossel do deck: chega rápido, quase sem rebote.
const DIAL_SPRING = { damping: 24, stiffness: 210, mass: 0.9 };
// Sem som depois disso, desiste.
const SIGNAL_TIMEOUT_MS = 15000;
// O dial vazio começa com as mais ouvidas do Brasil.
const SEED_COUNTRY = "BR";
const SEED_COUNT = 12;

// ── Estado ───────────────────────────────────────────────────────────────
// Fora do React: o item do deck e o touchpad chamam as ações direto.

const savedDial = buildDial(loadDial());

let state: RadioState = {
  open: false,
  dial: savedDial,
  current: placeOf(loadLastTuned(), savedDial) ?? savedDial[0] ?? null,
  status: "off",
  error: null,
  loadingDial: false,
  scan: null,
};

dialFrequency.value = state.current?.frequency ?? FM_MIN;

const listeners = new Set<() => void>();

function setState(patch: Partial<RadioState>) {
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

/** A estação com o lugar dela no dial, ou com a frequência própria se não estiver lá. */
function placeOf(station: Station | null, dial = state.dial): DialStation | null {
  if (!station) return null;
  return (
    dial.find((s) => s.stationuuid === station.stationuuid) ?? { ...station, frequency: frequencyOf(station) }
  );
}

// ── Player ───────────────────────────────────────────────────────────────

let player: AudioPlayer | null = null;
// O stream da estação atual já foi aberto (passou o TUNE_DELAY_MS). Antes
// disso, eventos do player ainda são da estação anterior.
let streaming = false;
let tuneTimer: ReturnType<typeof setTimeout> | null = null;
let signalTimer: ReturnType<typeof setTimeout> | null = null;

function getPlayer() {
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 1000 });
    player.addListener("playbackStatusUpdate", onStatus);
  }
  return player;
}

function clearTimers() {
  if (tuneTimer) clearTimeout(tuneTimer);
  if (signalTimer) clearTimeout(signalTimer);
  tuneTimer = null;
  signalTimer = null;
}

function onStatus(s: AudioStatus) {
  if (!streaming || state.status === "off" || state.status === "error") return;
  if (s.error) {
    fail(s.error);
    return;
  }
  if (s.timeControlStatus === "playing") {
    if (signalTimer) clearTimeout(signalTimer);
    signalTimer = null;
    if (state.status !== "playing") setState({ status: "playing", error: null });
  } else if (state.status === "playing" && s.timeControlStatus === "paused") {
    // Pausou por fora: tela bloqueada, fone desconectado, ligação.
    setState({ status: "paused" });
  } else if (state.status === "playing" && s.timeControlStatus === "waiting") {
    // O stream engasgou: volta a "sintonizando" e dá um prazo pra voltar.
    setState({ status: "tuning" });
    waitForSignal();
  }
}

function waitForSignal() {
  if (signalTimer) clearTimeout(signalTimer);
  signalTimer = setTimeout(() => {
    signalTimer = null;
    if (state.status === "tuning") fail("o stream não respondeu");
  }, SIGNAL_TIMEOUT_MS);
}

function fail(reason: string) {
  console.warn("[radio] sem sinal:", state.current?.name, reason);
  clearTimers();
  streaming = false;
  player?.pause();
  setState({ status: "error", error: "Sem sinal." });
}

/** Muda o dial na hora; o stream só abre depois de `delay` sem nova troca. */
function tune(station: DialStation, delay = TUNE_DELAY_MS) {
  clearTimers();
  streaming = false;
  player?.pause();
  // Arrastando, quem move a agulha é o dedo.
  if (!scanning) dialFrequency.value = withSpring(station.frequency, DIAL_SPRING);
  setState({ current: station, status: "tuning", error: null });
  tuneTimer = setTimeout(() => void openStream(station), delay);
}

async function openStream(station: DialStation) {
  tuneTimer = null;
  try {
    // doNotMix é exigido pros controles da tela bloqueada.
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    });
  } catch (error) {
    console.warn("[radio] audio mode:", error);
  }
  // Trocou de estação (ou pausou) enquanto configurava.
  if (state.status !== "tuning" || state.current?.stationuuid !== station.stationuuid) return;

  const p = getPlayer();
  streaming = true;
  p.replace({ uri: station.url_resolved || station.url });
  p.play();
  p.setActiveForLockScreen(
    true,
    {
      title: station.name,
      artist: `${formatFrequency(station.frequency)} FM`,
      artworkUrl: station.favicon.startsWith("https://") ? station.favicon : undefined,
    },
    { isLiveStream: true },
  );
  waitForSignal();
  countClick(station.stationuuid);
  saveLastTuned(station);
}

// ── Ações ────────────────────────────────────────────────────────────────

// ── Varredura (arrastar o dial no touchpad) ──────────────────────────────
// A agulha segue o dedo continuamente; passando perto de uma estação ela
// trava (vibra e, se parar ali, começa a tocar). Ao soltar, o dial continua
// com a velocidade do dedo e assenta na estação mais próxima.

let scanning = false;
let scanFrom = FM_MIN;
let scanOrigin: DialStation | null = null;
let scanLocked: DialStation | null = null;
let scanFrequency = FM_MIN;

const clampFm = (f: number) => Math.min(FM_MAX, Math.max(FM_MIN, f));

/** Estações onde a agulha pode parar: o dial e a atual, mesmo fora dele. */
function stops() {
  const { dial, current } = state;
  if (!current || dial.some((s) => s.stationuuid === current.stationuuid)) return dial;
  return [...dial, current];
}

function nearest(f: number, list = stops()) {
  let best: DialStation | null = null;
  for (const s of list) {
    if (!best || Math.abs(s.frequency - f) < Math.abs(best.frequency - f)) best = s;
  }
  return best;
}

/** Vizinha da estação naquela direção (← sobe a frequência, como no deck). */
function neighbor(from: DialStation, direction: "left" | "right"): DialStation | undefined {
  const up = direction === "left";
  return stops()
    .filter((s) => (up ? s.frequency > from.frequency : s.frequency < from.frequency))
    .sort((a, b) => (up ? a.frequency - b.frequency : b.frequency - a.frequency))[0];
}

/** O dedo encostou e começou a arrastar na horizontal. */
export function beginScan() {
  scanning = true;
  // Pega a agulha onde ela estiver, mesmo no meio da mola.
  cancelAnimation(dialFrequency);
  scanFrom = dialFrequency.value;
  scanFrequency = scanFrom;
  scanOrigin = state.current;
  scanLocked = state.current && Math.abs(state.current.frequency - scanFrom) <= LOCK_MHZ ? state.current : null;
  setState({ scan: { frequency: scanFrom, station: scanLocked } });
}

/**
 * Move a agulha com o dedo (arrastar pra esquerda sobe a frequência, a régua
 * anda junto). Devolve true quando travou numa estação nova, pra vibrar.
 */
export function scanBy(translationX: number) {
  if (!scanning) return false;
  const f = clampFm(scanFrom - translationX / PX_PER_MHZ);
  scanFrequency = f;
  dialFrequency.value = f;

  const near = nearest(f);
  const locked = near && Math.abs(near.frequency - f) <= LOCK_MHZ ? near : null;
  const changed = locked?.stationuuid !== scanLocked?.stationuuid;
  if (changed) {
    scanLocked = locked;
    if (locked) {
      tune(locked);
    } else {
      // Entre estações: silêncio, como chiado de rádio.
      clearTimers();
      streaming = false;
      player?.pause();
      setState({ status: "tuning", error: null });
    }
  }
  // Só re-renderiza quando muda o número mostrado (0.1 MHz) ou a trava.
  const shown = Math.round(f * 10) / 10;
  if (changed || shown !== state.scan?.frequency) setState({ scan: { frequency: shown, station: locked } });
  return changed && !!locked;
}

/** Soltou: segue com a velocidade do dedo e assenta na estação mais próxima. */
export function endScan(translationX: number, velocityX: number) {
  if (!scanning) return;
  scanning = false;
  const projected = clampFm(scanFrequency - (velocityX * FLING_S) / PX_PER_MHZ);
  let target = nearest(projected);

  const swiped = Math.abs(translationX) >= MIN_SWIPE_DISTANCE || Math.abs(velocityX) >= MIN_SWIPE_VELOCITY;
  if (target && scanOrigin && target.stationuuid === scanOrigin.stationuuid && swiped) {
    target = neighbor(scanOrigin, translationX < 0 ? "left" : "right") ?? target;
  }
  setState({ scan: null });

  if (!target) {
    dialFrequency.value = withSpring(state.current?.frequency ?? scanFrequency, DIAL_SPRING);
    return;
  }
  // Já tocando (ou com o stream abrindo) nela: deixa seguir; senão abre na hora.
  const alreadyOn =
    target.stationuuid === state.current?.stationuuid && (state.status === "playing" || streaming);
  if (!alreadyOn) tune(target, 0);
  // A mola parte com a velocidade do dedo: o dial não freia de repente.
  dialFrequency.value = withSpring(target.frequency, { ...DIAL_SPRING, velocity: -velocityX / PX_PER_MHZ });
}

export function togglePlay() {
  if (state.status === "playing" || state.status === "tuning") {
    clearTimers();
    player?.pause();
    setState({ status: "paused" });
    return;
  }
  // Rádio é ao vivo: retomar reabre o stream, em vez de tocar o que ficou no buffer.
  const station = state.current ?? state.dial[0];
  if (station) tune(station, 0);
}

/** Desliga de vez: para o stream e tira da tela bloqueada. */
export function stopRadio() {
  if (state.status === "off") return;
  clearTimers();
  streaming = false;
  player?.pause();
  player?.clearLockScreenControls();
  setState({ status: "off", error: null });
}

/** Liga na última estação (ou na primeira do dial), sem abrir o painel. */
export async function powerOn() {
  if (!state.current && state.dial.length === 0 && !wasSeeded()) await seedDial();
  const station = state.current ?? state.dial[0];
  if (station) tune(station, 0);
}

/** Abre o painel no lugar do deck e liga o rádio, se estiver desligado. */
export async function openRadio() {
  setState({ open: true });
  if (state.status === "off" || state.status === "error") await powerOn();
}

/** Volta pro deck; o rádio continua tocando. */
export function closeRadio() {
  setState({ open: false });
}

/** Toca uma estação escolhida na busca; o painel abre pra quando voltar. */
export function tuneStation(station: Station) {
  setState({ open: true });
  tune(placeOf(station)!, 0);
}

// ── Dial ─────────────────────────────────────────────────────────────────

function setDial(stations: Station[]) {
  const dial = buildDial(stations);
  // Grava sem a frequência: ela é recalculada (pode mudar com colisões).
  saveDial(dial.map(({ frequency: _, ...station }) => station));
  setState({ dial, current: placeOf(state.current, dial) });
}

export function isOnDial(stationuuid: string) {
  return state.dial.some((s) => s.stationuuid === stationuuid);
}

export function addToDial(station: Station) {
  if (!isOnDial(station.stationuuid)) setDial([...state.dial, station]);
}

/** Tirar a estação atual do dial não para o som: ela só fica fora dele. */
export function removeFromDial(stationuuid: string) {
  setDial(state.dial.filter((s) => s.stationuuid !== stationuuid));
}

async function seedDial() {
  setState({ loadingDial: true });
  try {
    setDial(await topStations({ countrycode: SEED_COUNTRY, limit: SEED_COUNT }));
    markSeeded();
    if (!state.current) setState({ current: state.dial[0] ?? null });
  } catch (error) {
    setState({ status: "error", error: error instanceof Error ? error.message : "Sem conexão." });
  } finally {
    setState({ loadingDial: false });
  }
}
