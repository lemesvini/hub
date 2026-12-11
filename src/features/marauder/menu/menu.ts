import type { SFSymbol } from "expo-symbols";
import { Linking } from "react-native";
import { modeName, securityName, type ListKind } from "../link/protocol";
import {
  connectBoard,
  disconnectBoard,
  getSnapshot,
  refreshList,
  runCommand,
  type MarauderState,
  type Sighting,
  type SightingKind,
} from "../marauder-store";
import {
  getMenu,
  popScreen,
  pushScreen,
  resetMenu,
  setCursor,
  setMenu,
  topEntry,
  type LiveKind,
  type MenuId,
  type MenuState,
  type Pick,
  type Screen,
} from "./menu-store";

// O menu do Marauder: nomes e cores do original, só com o que a ponte devolve
// para o app. Os comandos que ela bloqueia (Bluetooth, wardrive…) e os ataques
// ficam de fora.

/** Cores do menu original (display TFT). */
const TFT = {
  white: "#FFFFFF",
  grey: "#B8B8B8",
  lime: "#A6FF00",
  green: "#00E676",
  cyan: "#00E5FF",
  sky: "#87CEEB",
  magenta: "#FF5CFF",
  yellow: "#FFE600",
  orange: "#FF9F1A",
  red: "#FF5252",
};

export type Row = {
  key: string;
  label: string;
  /** Fica à direita. */
  detail?: string;
  color: string;
  icon?: SFSymbol;
  onSelect?: () => void;
};

export type MenuView = {
  title: string;
  /** Texto grande acima das linhas (sem conexão). */
  message?: string;
  rows: Row[];
  /** Linha selecionada. */
  cursor: number;
};

type Live = {
  title: string;
  cmd: string;
  lists: ListKind[];
  /** Achados mostrados como linhas. */
  sees?: SightingKind;
  /** Ouve um canal só, o do menu. */
  oneChannel?: boolean;
};

const LIVE: Record<LiveKind, Live> = {
  scan: { title: "Scan AP/STA", cmd: "scan", lists: ["aps", "stations"] },
  beacons: { title: "Beacon Sniff", cmd: "sniffbeacon", lists: [], oneChannel: true },
  probes: { title: "Probe Request Sniff", cmd: "sniffprobe", lists: ["probes"] },
  deauth: { title: "Deauth Sniff", cmd: "sniffdeauth", lists: [], sees: "deauth" },
  // Sem -d: só escuta, não derruba ninguém para forçar a reconexão.
  eapol: { title: "EAPOL/PMKID Scan", cmd: "sniffpmkid", lists: [], sees: "eapol" },
  sae: { title: "SAE Commit", cmd: "sniffsae", lists: [], sees: "sae" },
  pwn: { title: "Detect Pwnagotchi", cmd: "sniffpwn", lists: [], sees: "pwn" },
  pine: { title: "Detect Pineapple", cmd: "sniffpinescan", lists: [], sees: "pine" },
  multi: { title: "Detect MultiSSID", cmd: "sniffmultissid", lists: [], sees: "multi" },
  drones: { title: "Remote ID", cmd: "remoteid scan", lists: [], sees: "drone" },
  raw: { title: "Raw Sniff", cmd: "sniffraw", lists: [] },
  monitor: { title: "Packet Monitor", cmd: "chananalyzer", lists: [], oneChannel: true },
  channels: { title: "Channel Analyzer", cmd: "chanact", lists: [] },
  signal: { title: "Signal Monitor", cmd: "sniffbeacon", lists: [], oneChannel: true },
  ping: { title: "Ping Scan", cmd: "pingscan", lists: ["ips"] },
  arp: { title: "ARP Scan", cmd: "arpscan", lists: ["ips"] },
};

const LISTS: Record<ListKind, { title: string; color: string; icon: SFSymbol }> = {
  aps: { title: "Access Points", color: TFT.lime, icon: "wifi" },
  stations: { title: "Stations", color: TFT.magenta, icon: "iphone" },
  probes: { title: "Probe SSIDs", color: TFT.cyan, icon: "questionmark.circle" },
  ips: { title: "IPs", color: TFT.sky, icon: "network" },
};

const CHANNELS = Array.from({ length: 13 }, (_, i) => i + 1);
// Entrar no Wi-Fi demora, e a placa só responde depois.
const JOIN_TIMEOUT_MS = 20_000;

// ── Abrir, fechar e navegar ──────────────────────────────────────────────

export function openMarauder() {
  resetMenu(true);
  connectBoard();
}

/** Para o que estiver rodando e solta a placa. */
export function closeMarauder() {
  resetMenu(false);
  const stopped = isRunning(getSnapshot()) ? runCommand("stop") : Promise.resolve();
  void stopped.then(() => {
    // Reabriu enquanto parava: continua conectado.
    if (!getMenu().open) disconnectBoard();
  });
}

/** Tenta conectar de novo, com o logo. */
function reconnect() {
  setMenu({ booting: true });
  connectBoard();
}

/** O logo terminou (ou foi pulado). */
export function endBoot() {
  setMenu({ booting: false });
}

export function goBack() {
  const menu = getMenu();
  if (menu.booting || menu.stack.length === 1 || getSnapshot().status !== "connected") {
    closeMarauder();
    return;
  }
  const { id } = topEntry(menu).screen;
  if (id === "live" || id === "motion" || id === "hunt") void runCommand("stop");
  popScreen();
}

/** Move a seleção; `false` = já estava na ponta. */
export function moveCursor(step: 1 | -1): boolean {
  if (getMenu().booting) return false;
  const { cursor, rows } = viewOf(getMenu(), getSnapshot());
  const next = cursor + step;
  if (next < 0 || next >= rows.length) return false;
  setCursor(next);
  return true;
}

export function selectCurrent() {
  if (getMenu().booting) {
    // O toque pula o logo, se já conectou.
    if (getSnapshot().status === "connected") endBoot();
    return;
  }
  const { cursor, rows } = viewOf(getMenu(), getSnapshot());
  rows[cursor]?.onSelect?.();
}

/** Toque direto numa linha do painel. */
export function selectRow(index: number) {
  const row = viewOf(getMenu(), getSnapshot()).rows[index];
  if (!row) return;
  setCursor(index);
  row.onSelect?.();
}

// ── Ações na placa ───────────────────────────────────────────────────────

/** Com scan, sniff ou csimotion em andamento (conectado ao Wi-Fi não conta). */
function isRunning({ status, mode }: MarauderState) {
  return status === "connected" && mode !== null && mode !== 0 && mode !== 52;
}

/** Mostra no rodapé o que está sendo feito. O erro, o painel lê do store. */
async function act(label: string, action: () => Promise<boolean>) {
  setMenu({ note: `${label}…` });
  const ok = await action();
  // Só troca o próprio aviso: a tela pode ter mudado nesse meio-tempo.
  if (getMenu().note === `${label}…`) setMenu({ note: ok ? `✓ ${label}` : null });
}

const run = (label: string, cmd: string, timeoutMs?: number) =>
  void act(label, () => runCommand(cmd, timeoutMs));

function startLive(live: LiveKind) {
  const { title, cmd, oneChannel } = LIVE[live];
  void act(title, async () => {
    // Depois de um scan, o rádio pode ter parado num canal sem redes.
    if (oneChannel && !(await runCommand(`channel -s ${getMenu().channel}`))) return false;
    return runCommand(cmd);
  });
}

function openLive(live: LiveKind) {
  pushScreen({ id: "live", live });
  startLive(live);
}

function loadList(kind: ListKind) {
  void act(LISTS[kind].title, async () => {
    setMenu({ loading: true });
    const ok = await refreshList(kind);
    setMenu({ loading: false });
    return ok;
  });
}

function openList(kind: ListKind, pick?: Pick) {
  pushScreen({ id: "list", kind, pick });
  loadList(kind);
}

function startMotion(index: number) {
  run("CSI Motion", `csimotion start ${index}`);
}

function openMotion(index: number) {
  pushScreen({ id: "motion", index });
  startMotion(index);
}

const PICKS = {
  fox: { title: "Fox Hunt", icon: "scope" },
  count: { title: "Packet Count", icon: "number" },
} as const;

function startHunt({ cmd, pick }: Extract<Screen, { id: "hunt" }>) {
  run(PICKS[pick].title, cmd);
}

function openHunt(pick: "fox" | "count", name: string, cmd: string) {
  const screen = { id: "hunt", pick, name, cmd } as const;
  pushScreen(screen);
  startHunt(screen);
}

/** Abre o que se escolheu fazer com uma rede da lista. */
function openPick(pick: Pick, name: string, index: number) {
  if (pick === "motion") openMotion(index);
  else openHunt(pick, name, `foxhunt -w ${index}`);
}

function setChannel(channel: number) {
  setMenu({ channel });
  run(`Channel ${channel}`, `channel -s ${channel}`);
}

// ── Telas ────────────────────────────────────────────────────────────────

const back: Row = { key: "back", label: "Back", color: TFT.grey, icon: "chevron.left", onSelect: goBack };

const go = (label: string, id: MenuId, color: string, icon: SFSymbol): Row => ({
  key: label,
  label,
  color,
  icon,
  onSelect: () => pushScreen({ id }),
});

const info = (label: string, detail: string): Row => ({ key: label, label, detail, color: TFT.grey });

const item = (label: string, color: string, icon: SFSymbol, onSelect: () => void): Row => ({
  key: label,
  label,
  color,
  icon,
  onSelect,
});

const toggle = (running: boolean, start: () => void): Row =>
  running
    ? { ...item("Stop", TFT.red, "stop.fill", () => run("Stop", "stop")), key: "toggle" }
    : { ...item("Start", TFT.green, "play.fill", start), key: "toggle" };

/** O que o painel mostra agora. O touchpad usa a mesma função para agir. */
export function viewOf(menu: MenuState, marauder: MarauderState): MenuView {
  const { screen, cursor } = topEntry(menu);
  const view = marauder.status === "connected" ? screenOf(screen, menu, marauder) : offlineView(marauder);
  const first = view.rows[0] === back ? 1 : 0;
  return { ...view, cursor: Math.max(0, Math.min(cursor ?? first, view.rows.length - 1)) };
}

type Content = Omit<MenuView, "cursor">;

function offlineView({ bluetooth, status, error }: MarauderState): Content {
  const title = "ESP32 Marauder";
  const exit = item("Exit", TFT.grey, "xmark", closeMarauder);
  if (bluetooth === "unauthorized") {
    const settings = item("Settings", TFT.yellow, "gearshape", () => void Linking.openSettings());
    return { title, message: "Sem permissão de Bluetooth", rows: [settings, exit] };
  }
  if (bluetooth === "poweredOff") return { title, message: "Ligue o Bluetooth do iPhone", rows: [exit] };
  switch (status) {
    case "searching":
      return { title, message: "Procurando a placa…", rows: [exit] };
    case "reconnecting":
      return { title, message: "Reconectando…", rows: [exit] };
    case "disconnected": {
      const retry = item("Try again", TFT.green, "arrow.clockwise", reconnect);
      return { title, message: error?.message ?? "Placa desconectada", rows: [retry, exit] };
    }
    default:
      return { title, message: "Conectando…", rows: [exit] };
  }
}

function screenOf(screen: Screen, menu: MenuState, marauder: MarauderState): Content {
  const { lists, mode, temperature, device, beacons } = marauder;

  switch (screen.id) {
    case "root":
      return {
        title: "ESP32 Marauder",
        rows: [
          go("WiFi", "wifi", TFT.lime, "wifi"),
          go("Device", "device", TFT.sky, "cpu"),
          item("Reboot", TFT.yellow, "arrow.clockwise", () => run("Reboot", "reboot")),
          item("Exit", TFT.grey, "xmark", closeMarauder),
        ],
      };

    case "wifi":
      return {
        title: "WiFi",
        rows: [
          back,
          go("Sniffers", "sniffers", TFT.yellow, "dot.radiowaves.left.and.right"),
          go("Scanners", "scanners", TFT.orange, "magnifyingglass"),
          go("Lists", "lists", TFT.lime, "list.bullet"),
          go("General", "general", TFT.magenta, "slider.horizontal.3"),
        ],
      };

    case "sniffers":
      return {
        title: "Sniffers",
        rows: [
          back,
          item(LIVE.scan.title, TFT.lime, "wifi", () => openLive("scan")),
          item(LIVE.beacons.title, TFT.magenta, "antenna.radiowaves.left.and.right", () => openLive("beacons")),
          item(LIVE.probes.title, TFT.cyan, "questionmark.circle", () => openLive("probes")),
          item(LIVE.deauth.title, TFT.red, "wifi.slash", () => openLive("deauth")),
          item(LIVE.eapol.title, TFT.yellow, "key", () => openLive("eapol")),
          item(LIVE.sae.title, TFT.orange, "lock.shield", () => openLive("sae")),
          item(LIVE.raw.title, TFT.white, "waveform", () => openLive("raw")),
          item(LIVE.monitor.title, TFT.sky, "waveform.path.ecg", () => openLive("monitor")),
          item(LIVE.channels.title, TFT.cyan, "chart.bar", () => openLive("channels")),
          item("Packet Count", TFT.orange, "number", () => pushScreen({ id: "target", pick: "count" })),
          item(LIVE.signal.title, TFT.lime, "cellularbars", () => openLive("signal")),
          item("Fox Hunt", TFT.green, "scope", () => pushScreen({ id: "target", pick: "fox" })),
          item(LIVE.pwn.title, TFT.magenta, "face.smiling", () => openLive("pwn")),
          item(LIVE.pine.title, TFT.yellow, "exclamationmark.triangle", () => openLive("pine")),
          item(LIVE.multi.title, TFT.magenta, "square.stack", () => openLive("multi")),
          item(LIVE.drones.title, TFT.sky, "airplane", () => openLive("drones")),
          item("CSI Motion", TFT.orange, "figure.walk", () => openList("aps", "motion")),
        ],
      };

    case "target":
      return {
        title: PICKS[screen.pick].title,
        rows: [
          back,
          item(LISTS.aps.title, LISTS.aps.color, LISTS.aps.icon, () => openList("aps", screen.pick)),
          item(LISTS.stations.title, LISTS.stations.color, LISTS.stations.icon, () => openList("stations", screen.pick)),
        ],
      };

    case "scanners":
      return {
        title: "Scanners",
        rows: [
          back,
          item("Join Saved WiFi", TFT.white, "wifi", () => run("Join Saved WiFi", "join -s", JOIN_TIMEOUT_MS)),
          item(LIVE.ping.title, TFT.green, "network", () => openLive("ping")),
          item(LIVE.arp.title, TFT.cyan, "network", () => openLive("arp")),
        ],
      };

    case "lists":
      return { title: "Lists", rows: [back, ...(Object.keys(LISTS) as ListKind[]).map(listRow)] };

    case "general":
      return {
        title: "General",
        rows: [
          back,
          { ...go("Set Channel", "channel", TFT.cyan, "dial.medium"), detail: String(menu.channel) },
          item("Channel Hop On", TFT.green, "shuffle", () => run("Channel Hop On", "settings -s ChanHop enable")),
          item("Channel Hop Off", TFT.orange, "lock", () => run("Channel Hop Off", "settings -s ChanHop disable")),
          item("Clear APs", TFT.red, "trash", () => run("Clear APs", "clearlist -a")),
          item("Clear Stations", TFT.red, "trash", () => run("Clear Stations", "clearlist -c")),
        ],
      };

    case "channel":
      return {
        title: "Set Channel",
        rows: [
          back,
          ...CHANNELS.map((ch) => ({
            key: String(ch),
            label: `Channel ${ch}`,
            detail: ch === menu.channel ? "✓" : undefined,
            color: TFT.cyan,
            onSelect: () => setChannel(ch),
          })),
        ],
      };

    case "device":
      return {
        title: "Device",
        rows: [
          back,
          info("Board", device?.name ?? "—"),
          info("Mode", mode === null ? "—" : modeName(mode)),
          info("Temperature", temperature === null ? "—" : `${temperature.toFixed(1)} °C`),
          info("ID", device?.id.slice(0, 8) ?? "—"),
        ],
      };

    case "live": {
      const { title, lists: results, sees, oneChannel } = LIVE[screen.live];
      const running = isRunning(marauder);
      return {
        title,
        rows: [
          back,
          toggle(running, () => startLive(screen.live)),
          ...(oneChannel ? [channelRow("Channel +", 1, menu.channel), channelRow("Channel −", -1, menu.channel)] : []),
          ...results.map(listRow),
          ...(screen.live === "beacons" ? beacons : screen.live === "signal" ? strongestFirst(beacons) : []).map((b) => ({
            key: b.bssid,
            label: b.ssid || "(oculta)",
            detail: `ch ${b.ch} · ${b.rssi}`,
            color: signalColor(b.rssi),
          })),
          ...(sees ? marauder.sightings.filter((s) => s.ev === sees) : []).map((s) => sightingRow(s, marauder)),
          ...packetRows(screen.live, marauder),
        ],
      };
    }

    case "list":
      return listView(screen.kind, screen.pick, menu, marauder);

    case "ap": {
      const ap = lists.aps?.items[screen.index];
      if (!ap) return { title: "AP Info", rows: [back] };
      return {
        title: "AP Info",
        rows: [
          back,
          ...(lists.aps?.complete
            ? [
                item("Fox Hunt", TFT.green, "scope", () => openPick("fox", ap.ssid || ap.bssid, screen.index)),
                item("CSI Motion", TFT.orange, "figure.walk", () => openMotion(screen.index)),
              ]
            : []),
          info("SSID", ap.ssid || "(oculta)"),
          info("BSSID", ap.bssid),
          info("Channel", String(ap.ch)),
          info("Signal", `${ap.rssi} dBm`),
          info("Security", securityName(ap.sec)),
        ],
      };
    }

    case "hunt":
      return {
        title: `${PICKS[screen.pick].title}: ${screen.name}`,
        rows: [back, toggle(isRunning(marauder), () => startHunt(screen))],
      };

    case "motion":
      return {
        title: "CSI Motion",
        rows: [
          back,
          toggle(isRunning(marauder), () => startMotion(screen.index)),
          item("Recalibrate", TFT.yellow, "arrow.clockwise", () => run("Recalibrate", "csimotion recalibrate")),
        ],
      };
  }
}

function listRow(kind: ListKind): Row {
  const { title, color, icon } = LISTS[kind];
  return item(title, color, icon, () => openList(kind));
}

function channelRow(label: string, step: 1 | -1, channel: number): Row {
  const count = CHANNELS.length;
  return {
    ...item(label, TFT.cyan, step > 0 ? "plus" : "minus", () =>
      setChannel(((getMenu().channel - 1 + step + count) % count) + 1),
    ),
    detail: String(channel),
  };
}

const strongestFirst = (beacons: MarauderState["beacons"]) => [...beacons].sort((a, b) => b.rssi - a.rssi);

/** Nome da rede, se ela está na última lista que veio da placa. */
function nameOf(mac: string, { lists }: MarauderState) {
  return lists.aps?.items.find((ap) => ap.bssid.toUpperCase() === mac.toUpperCase())?.ssid || mac;
}

function sightingRow(s: Sighting, marauder: MarauderState): Row {
  const row = (label: string, detail: string, color: string): Row => ({ key: s.key, label, detail, color });
  switch (s.ev) {
    case "deauth":
    case "sae": {
      const to = /^(FF:){5}FF$/i.test(s.to) ? "todos" : s.to.slice(-8);
      return row(nameOf(s.bssid, marauder), `→ ${to} · ${s.count}x`, s.ev === "deauth" ? TFT.red : TFT.orange);
    }
    case "eapol":
      return row(
        s.ssid || nameOf(s.bssid, marauder),
        s.msgs.length ? `msg ${s.msgs.join(" ")} · ${s.count}x` : `${s.count}x`,
        TFT.yellow,
      );
    case "pwn":
      return row(s.ssid || s.bssid, `${s.pwnd} redes · ${s.rssi}`, TFT.magenta);
    case "pine":
    case "multi":
      return row(s.ssid || s.bssid, `ch ${s.ch} · ${s.rssi}`, signalColor(s.rssi));
    case "drone":
      return row(s.uas || s.mac, s.height === undefined ? `${s.rssi} dBm` : `${s.height} m · ${s.rssi}`, TFT.sky);
  }
}

/** Raw Sniff soma desde o início; o Packet Monitor mostra o último segundo. */
function packetRows(live: LiveKind, { packets }: MarauderState): Row[] {
  if (!packets || (live !== "raw" && live !== "monitor")) return [];
  const { mgmt, data, beacon, probe, deauth, eapol } = live === "raw" ? packets.total : packets.last;
  const unit = live === "raw" ? "" : "/s";
  return [
    info("Mgmt", `${mgmt}${unit}`),
    info("Data", `${data}${unit}`),
    info("Beacon", `${beacon}${unit}`),
    info("Probe Req", `${probe}${unit}`),
    info("Deauth", `${deauth}${unit}`),
    info("EAPOL", `${eapol}${unit}`),
  ];
}

function listView(kind: ListKind, pick: Pick | undefined, menu: MenuState, { lists }: MarauderState): Content {
  const list = lists[kind];
  const rows: Row[] = [back, item("Refresh", TFT.yellow, "arrow.clockwise", () => loadList(kind))];

  switch (kind) {
    case "aps": {
      // Faltando linhas, a posição aqui pode não ser a da placa.
      const canPick = !!lists.aps?.complete && !menu.loading;
      lists.aps?.items.forEach((ap, index) =>
        rows.push({
          key: `${index}-${ap.bssid}`,
          label: ap.ssid || "(oculta)",
          detail: `ch ${ap.ch} · ${ap.rssi}`,
          color: signalColor(ap.rssi),
          onSelect: pick ? (canPick ? () => openPick(pick, ap.ssid || ap.bssid, index) : undefined) : () => pushScreen({ id: "ap", index }),
        }),
      );
      break;
    }
    case "stations": {
      const canHunt = pick && pick !== "motion" && !!lists.stations?.complete && !menu.loading;
      lists.stations?.items.forEach((station, index) =>
        rows.push({
          key: `${index}-${station.mac}`,
          label: station.mac,
          detail: (lists.aps?.complete && lists.aps.items[station.ap]?.ssid) || `${station.packets} pkts`,
          color: LISTS.stations.color,
          onSelect: canHunt ? () => openHunt(pick, station.mac, `foxhunt -s ${station.ap} ${index}`) : undefined,
        }),
      );
      break;
    }
    case "probes":
      lists.probes?.items.forEach((probe, index) =>
        rows.push({
          key: `${index}-${probe.ssid}`,
          label: probe.ssid || "(vazio)",
          detail: `${probe.requests}x`,
          color: LISTS.probes.color,
        }),
      );
      break;
    case "ips":
      lists.ips?.items.forEach((ip, index) => rows.push({ key: `${index}-${ip}`, label: ip, color: LISTS.ips.color }));
      break;
  }

  if (list && !list.items.length && !menu.loading) rows.push(info("Lista vazia", pick ? "rode o Scan AP/STA" : ""));
  if (list && !list.complete && !menu.loading) rows.push(info("Lista incompleta", "Refresh"));

  const title = pick ? (kind === "stations" ? "Select Station" : "Select AP") : LISTS[kind].title;
  return { title: list ? `${title} (${list.items.length})` : title, rows };
}

/** Verde = perto, vermelho = longe. */
function signalColor(rssi: number) {
  if (rssi >= -60) return TFT.green;
  if (rssi >= -75) return TFT.yellow;
  return TFT.red;
}
