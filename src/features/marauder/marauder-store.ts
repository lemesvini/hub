import { AppState } from "react-native";
import type { BluetoothState } from "../../../modules/ble-uart";
import {
  command,
  getList,
  link,
  MarauderError,
  onEvent,
  toMarauderError,
  type ListResult,
} from "./link/client";
import type { ListItems, ListKind, MarauderEvent } from "./link/protocol";
import { loadDevice, saveDevice, type Device } from "./storage";

export type MarauderStatus =
  | "disconnected"
  | "connecting" // direto na placa já conhecida
  | "searching"
  | "reconnecting" // caiu sem o usuário pedir
  | "connected";

type EventOf<K extends MarauderEvent["ev"]> = Omit<Extract<MarauderEvent, { ev: K }>, "ev">;

export type Beacon = EventOf<"beacon"> & { seenAt: number };
export type Motion = EventOf<"motion">;
export type Fox = EventOf<"fox">;
export type Packets = EventOf<"packets">;

/** Sniffs que juntam achados numa lista. */
export type SightingKind = "deauth" | "sae" | "eapol" | "pwn" | "pine" | "multi" | "drone";
/** Um achado: o último evento dele, e quantos já vieram. */
export type Sighting = Extract<MarauderEvent, { ev: SightingKind }> & {
  key: string;
  count: number;
  /** Só EAPOL: mensagens do handshake já ouvidas. */
  msgs: number[];
};

export type SavedList<T> = ListResult<T> & { updatedAt: number };

export type MarauderState = {
  /** Bluetooth do iPhone. "unauthorized" = permissão negada (só nos Ajustes). */
  bluetooth: BluetoothState;
  status: MarauderStatus;
  /** Última placa conectada. */
  device: Device | null;
  mode: number | null;
  temperature: number | null;
  motion: Motion | null;
  /** Último erro; some quando a próxima ação dá certo. */
  error: MarauderError | null;
  lists: { [K in ListKind]: SavedList<ListItems[K]> | null };
  /** Redes ouvidas no `sniffbeacon`, uma por bssid. */
  beacons: Beacon[];
  /** O que o sniff atual (ou o último) achou, na ordem em que apareceu. */
  sightings: Sighting[];
  fox: Fox | null;
  /** Último segundo, soma desde o início e total de cada segundo (o mais novo no fim). */
  packets: { last: Packets; total: Packets; history: number[] } | null;
  /** Pacotes por canal; a posição 0 é o canal 1. */
  channels: number[] | null;
};

const BOARD_NAME = "Marauder Hub";
const CONNECT_TIMEOUT_MS = 5000;
const SEARCH_TIMEOUT_MS = 8000;
// Espera entre as tentativas de reconectar (a última se repete) e quando desistir.
const RETRY_DELAYS_MS = [1000, 2000, 5000, 10_000];
const RETRY_FOR_MS = 60_000;
const BEACON_FLUSH_MS = 250;
const MAX_BEACONS = 200;
const MAX_SIGHTINGS = 100;
const PACKET_HISTORY = 40;
// O Marauder não desliga sozinho a varredura anterior (o csimotion, por exemplo).
const STARTS_SCAN = /^(scan|sniff|csimotion start|foxhunt|remoteid|chananalyzer|chanact)/;

/** O que só vale com a placa conectada. */
const OFFLINE = { mode: null, temperature: null, motion: null };

/** O que um scan junta, e o próximo apaga. */
const NO_RESULTS = { sightings: [], fox: null, packets: null, channels: null };

// ── Estado ───────────────────────────────────────────────────────────────

let state: MarauderState = {
  ...OFFLINE,
  ...NO_RESULTS,
  bluetooth: link.getBluetoothState(),
  status: "disconnected",
  device: loadDevice(),
  error: null,
  lists: { aps: null, stations: null, probes: null, ips: null },
  beacons: [],
};

const listeners = new Set<() => void>();

function setState(patch: Partial<MarauderState>) {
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

// ── Conexão ──────────────────────────────────────────────────────────────

// O usuário quer estar conectado (só o disconnectBoard desfaz).
let wanted = false;
// Já conectou desde que ele pediu: se cair, vale insistir.
let hadLink = false;
// Um laço de conexão por vez; trocar o número cancela o que estiver rodando.
let currentLoop = 0;
let looping = false;
let cancelSearch: (() => void) | null = null;
// A conexão em andamento é a do connectOnLaunch, e o usuário ainda não pediu.
let launching = false;
let launchTried = false;

/** Conecta na última placa usada ou, se ela não responder, procura. */
export function connectBoard() {
  wanted = true;
  launching = false;
  if (state.status !== "disconnected") return;
  hadLink = false;
  setState({ status: "connecting", error: null });
  // Pede a permissão na primeira vez. O laço começa quando vier o "poweredOn".
  link.start();
}

/**
 * Uma tentativa só, ao abrir o app; resolve se achou a placa. Se ela cair
 * depois, não insiste. Sem placa salva não tenta, pra não pedir a permissão
 * do Bluetooth à toa. `false` também se o usuário conectou antes por conta própria.
 */
export function connectOnLaunch(): Promise<boolean> {
  if (launchTried || !state.device || state.status !== "disconnected") return Promise.resolve(false);
  launchTried = true;
  connectBoard();
  launching = true;
  return new Promise((resolve) => {
    const unsubscribe = subscribe(() => {
      if (state.status !== "connected" && state.status !== "disconnected") return;
      unsubscribe();
      if (launching) wanted = false;
      resolve(launching && state.status === "connected");
      launching = false;
    });
  });
}

export function disconnectBoard() {
  wanted = false;
  setState({ ...OFFLINE, status: "disconnected", error: null });
  cancelLoop();
}

function cancelLoop() {
  currentLoop++;
  looping = false;
  cancelSearch?.();
  link.disconnect();
}

function startLoop() {
  cancelLoop();
  looping = true;
  void connectLoop(currentLoop);
}

async function connectLoop(loop: number) {
  const retryUntil = Date.now() + (hadLink ? RETRY_FOR_MS : 0);
  for (let i = 0; ; i++) {
    try {
      const device = await reachBoard(loop);
      if (loop === currentLoop) onConnected(device);
      return;
    } catch (error) {
      if (loop !== currentLoop) return;
      const wait = RETRY_DELAYS_MS[Math.min(i, RETRY_DELAYS_MS.length - 1)];
      if (Date.now() + wait > retryUntil) {
        looping = false;
        // Desistiu de reconectar: ainda tenta quando o app ou o Bluetooth voltarem.
        if (!hadLink) wanted = false;
        setState({ status: "disconnected", error: toMarauderError(error) });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (loop !== currentLoop) return;
    }
  }
}

async function reachBoard(loop: number): Promise<Device> {
  const saved = state.device;
  if (saved) {
    setState({ status: hadLink ? "reconnecting" : "connecting" });
    try {
      await link.connect(saved.id, CONNECT_TIMEOUT_MS);
      return saved;
    } catch (error) {
      if (loop !== currentLoop) throw error;
    }
  }
  setState({ status: hadLink ? "reconnecting" : "searching" });
  const found = await searchBoard();
  await link.connect(found.id, CONNECT_TIMEOUT_MS);
  return found;
}

function searchBoard(): Promise<Device> {
  return new Promise((resolve, reject) => {
    const finish = (done: () => void) => {
      clearTimeout(timer);
      subscription.remove();
      cancelSearch = null;
      link.stopScan();
      done();
    };
    const fail = (message: string) => finish(() => reject(new MarauderError("timeout", message)));

    const timer = setTimeout(
      () => fail("Não achei a placa. Ela está ligada e sem outro app conectado?"),
      SEARCH_TIMEOUT_MS,
    );
    const subscription = link.addListener("onDiscover", ({ id, name }) => {
      // Outros aparelhos também usam o Nordic UART.
      if (name === BOARD_NAME || id === state.device?.id) finish(() => resolve({ id, name }));
    });
    cancelSearch = () => fail("Busca cancelada.");
    try {
      link.startScan();
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

function onConnected(device: Device) {
  looping = false;
  hadLink = true;
  saveDevice(device);
  setState({ status: "connected", device, error: null });
}

link.addListener("onLinkStatus", ({ status }) => {
  // Tentativas que falham são tratadas no laço; aqui, só a conexão que caiu.
  if (status !== "disconnected" || state.status !== "connected") return;
  setState({ ...OFFLINE, status: wanted ? "reconnecting" : "disconnected" });
  if (wanted) startLoop();
});

link.addListener("onBluetoothState", ({ state: bluetooth }) => {
  setState({ bluetooth });
  if (bluetooth === "poweredOn") {
    if (wanted && !looping && state.status !== "connected") startLoop();
  } else if (bluetooth !== "unknown") {
    cancelLoop();
    setState({ ...OFFLINE, status: "disconnected" });
  }
});

// Em segundo plano o iOS suspende o app e a conexão pode cair; os prazos do
// laço também passam, então na volta ele recomeça do zero.
let wasInBackground = false;
AppState.addEventListener("change", (status) => {
  if (status === "background") wasInBackground = true;
  if (status !== "active" || !wasInBackground) return;
  wasInBackground = false;
  if (wanted && state.bluetooth === "poweredOn" && state.status !== "connected") startLoop();
});

// ── Eventos da placa ─────────────────────────────────────────────────────

// Podem chegar dezenas de beacons por segundo: juntar antes de avisar a tela.
let newBeacons: Beacon[] = [];
let beaconTimer: ReturnType<typeof setTimeout> | null = null;

onEvent((event) => {
  switch (event.ev) {
    case "mode":
      // Saiu do csimotion: a última leitura não vale mais.
      setState({ mode: event.mode, motion: null });
      break;
    case "temp":
      setState({ temperature: event.c });
      break;
    case "motion":
      setState({ motion: { state: event.state, motion: event.motion, reliability: event.reliability, rate: event.rate } });
      break;
    case "beacon":
      newBeacons.push({ ssid: event.ssid, bssid: event.bssid, rssi: event.rssi, ch: event.ch, seenAt: Date.now() });
      beaconTimer ??= setTimeout(flushBeacons, BEACON_FLUSH_MS);
      break;
    case "deauth":
    case "sae":
    case "eapol":
    case "pwn":
    case "pine":
    case "multi":
    case "drone":
      newSightings.push(event);
      sightingTimer ??= setTimeout(flushSightings, BEACON_FLUSH_MS);
      break;
    case "fox":
      setState({ fox: event });
      break;
    case "packets":
      setState({ packets: addPackets(state.packets, event) });
      break;
    case "channels":
      setState({ channels: event.p });
      break;
  }
});

let newSightings: Extract<MarauderEvent, { ev: SightingKind }>[] = [];
let sightingTimer: ReturnType<typeof setTimeout> | null = null;

function flushSightings() {
  sightingTimer = null;
  const byKey = new Map(state.sightings.map((s) => [s.key, s]));
  for (const event of newSightings) {
    const key = `${event.ev} ${"to" in event ? `${event.bssid} ${event.to}` : "bssid" in event ? event.bssid : event.mac}`;
    const before = byKey.get(key);
    const msgs = new Set(before?.msgs);
    if (event.ev === "eapol" && event.msg > 0) msgs.add(event.msg);
    byKey.set(key, { ...event, key, count: (before?.count ?? 0) + 1, msgs: [...msgs].sort() });
  }
  newSightings = [];
  setState({ sightings: [...byKey.values()].slice(-MAX_SIGHTINGS) });
}

function addPackets(before: MarauderState["packets"], last: Packets): MarauderState["packets"] {
  const total = { ...last };
  if (before) {
    for (const kind of ["mgmt", "data", "beacon", "probe", "deauth", "eapol"] as const) total[kind] += before.total[kind];
  }
  return { last, total, history: [...(before?.history ?? []), last.mgmt + last.data].slice(-PACKET_HISTORY) };
}

function clearResults() {
  if (sightingTimer) clearTimeout(sightingTimer);
  sightingTimer = null;
  newSightings = [];
  setState(NO_RESULTS);
}

function flushBeacons() {
  beaconTimer = null;
  const byBssid = new Map(state.beacons.map((b) => [b.bssid, b]));
  for (const beacon of newBeacons) byBssid.set(beacon.bssid, beacon);
  newBeacons = [];
  setState({ beacons: [...byBssid.values()].slice(-MAX_BEACONS) });
}

function clearBeacons() {
  if (beaconTimer) clearTimeout(beaconTimer);
  beaconTimer = null;
  newBeacons = [];
  setState({ beacons: [] });
}

// ── Ações ────────────────────────────────────────────────────────────────

/** Nunca rejeita: devolve se deu certo, e o erro fica em `state.error`. */
async function attempt(action: () => Promise<void>): Promise<boolean> {
  try {
    await action();
    if (state.error) setState({ error: null });
    return true;
  } catch (error) {
    setState({ error: toMarauderError(error) });
    return false;
  }
}

/**
 * Roda um comando do Marauder. `true` = a placa recebeu, não que ele funcionou.
 * A placa só responde depois de rodar: comando demorado precisa de mais prazo.
 */
export function runCommand(cmd: string, timeoutMs?: number): Promise<boolean> {
  return attempt(async () => {
    if (STARTS_SCAN.test(cmd)) {
      await command("stop");
      clearResults();
    }
    if (cmd === "sniffbeacon") clearBeacons();
    await command(cmd, timeoutMs);
  });
}

/** Busca uma lista na placa (para o scan antes) e guarda no estado. */
export function refreshList(kind: ListKind): Promise<boolean> {
  return attempt(async () => {
    const result = await getList(kind);
    setState({ lists: { ...state.lists, [kind]: { ...result, updatedAt: Date.now() } } });
  });
}
