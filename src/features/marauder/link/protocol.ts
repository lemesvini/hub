import { z } from "zod";

// Mensagens que a placa manda: uma linha JSON cada (ver docs/marauder-ble.md).

const id = z.string().optional();

const apSchema = z.object({
  ssid: z.string(),
  bssid: z.string(),
  ch: z.number(),
  rssi: z.number(),
  sec: z.number(),
});

const stationSchema = z.object({
  mac: z.string(),
  /** Posição da rede na lista `aps`. */
  ap: z.number(),
  packets: z.number(),
});

const probeSchema = z.object({ ssid: z.string(), requests: z.number() });

/** Um pacote que interessa ao sniff em andamento. */
const sniffed = { ssid: z.string(), bssid: z.string(), rssi: z.number(), ch: z.number() };
/** Idem, com destinatário. */
const addressed = { ...sniffed, to: z.string() };

const eventSchema = z.discriminatedUnion("ev", [
  z.object({ ev: z.literal("mode"), mode: z.number() }),
  z.object({
    ev: z.literal("motion"),
    state: z.enum(["CALIBRATING", "LOW DATA", "STILL", "POSSIBLE", "MOTION"]),
    motion: z.number(),
    reliability: z.number(),
    rate: z.number(),
  }),
  z.object({ ev: z.literal("beacon"), ssid: z.string(), bssid: z.string(), rssi: z.number(), ch: z.number() }),
  z.object({ ev: z.literal("temp"), c: z.number() }),
  z.object({ ev: z.literal("deauth"), ...addressed }),
  z.object({ ev: z.literal("sae"), ...addressed }),
  // `msg`: qual das 4 mensagens do handshake (0 = não identificada).
  z.object({ ev: z.literal("eapol"), ...addressed, msg: z.number() }),
  // `pwnd`: redes que o Pwnagotchi diz ter capturado.
  z.object({ ev: z.literal("pwn"), ...sniffed, pwnd: z.number() }),
  z.object({ ev: z.literal("pine"), ...sniffed }),
  z.object({ ev: z.literal("multi"), ...sniffed }),
  z.object({
    ev: z.literal("drone"),
    mac: z.string(),
    // Identificação que o drone anuncia. Não é `id`: esse marca resposta de pedido.
    uas: z.string().optional(),
    rssi: z.number(),
    lat: z.number().optional(),
    lon: z.number().optional(),
    height: z.number().optional(),
    speed: z.number().optional(),
  }),
  // Alvo do foxhunt. `age`: há quantos ms foi ouvido; `packets`: desde o início.
  z.object({ ev: z.literal("fox"), rssi: z.number(), ch: z.number(), age: z.number(), packets: z.number() }),
  // Pacotes ouvidos no último segundo.
  z.object({
    ev: z.literal("packets"),
    ch: z.number(),
    mgmt: z.number(),
    data: z.number(),
    beacon: z.number(),
    probe: z.number(),
    deauth: z.number(),
    eapol: z.number(),
  }),
  // Pacotes por canal; a posição 0 é o canal 1.
  z.object({ ev: z.literal("channels"), p: z.array(z.number()) }),
  // O único que também responde a um pedido (aí vem com `id`).
  z.object({ ev: z.literal("pong"), id }),
]);

const messageSchema = z.union([
  eventSchema,
  z.object({ id, ok: z.string() }),
  z.object({ id, err: z.string(), mode: z.number().optional() }),
  z.object({ id, done: z.string(), count: z.number() }),
  z.object({ id, ap: apSchema }),
  z.object({ id, station: stationSchema }),
  z.object({ id, probe: probeSchema }),
  z.object({ id, ip: z.string() }),
]);

export type Ap = z.infer<typeof apSchema>;
export type Station = z.infer<typeof stationSchema>;
export type Probe = z.infer<typeof probeSchema>;
export type MarauderEvent = z.infer<typeof eventSchema>;
export type Message = z.infer<typeof messageSchema>;

/** O que cada `get` devolve, por item. */
export type ListItems = { aps: Ap; stations: Station; probes: Probe; ips: string };
export type ListKind = keyof ListItems;

/** null = linha que não é do protocolo: fica no log e é ignorada. */
export function parseLine(line: string): Message | null {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    console.log("[marauder] não é JSON:", line);
    return null;
  }
  const result = messageSchema.safeParse(json);
  if (!result.success) {
    console.log("[marauder] mensagem desconhecida:", line);
    return null;
  }
  return result.data;
}

const MODES: Record<number, string> = {
  0: "parado",
  1: "sniffprobe",
  2: "sniffbeacon",
  3: "sniffpwn",
  4: "sniffpmkid",
  5: "sniffdeauth",
  25: "sniffraw",
  29: "foxhunt",
  46: "packet monitor",
  49: "scan",
  50: "sniffpinescan",
  51: "sniffmultissid",
  52: "conectado ao Wi-Fi",
  71: "channel analyzer",
  77: "sniffsae",
  87: "remoteid",
  89: "csimotion",
};

export function modeName(mode: number) {
  return MODES[mode] ?? `modo ${mode}`;
}

const SECURITY: Record<number, string> = {
  0: "aberta",
  1: "WEP",
  2: "WPA",
  3: "WPA2",
  4: "WPA3",
  5: "WPA/WPA2",
  6: "WPA2-Enterprise",
  7: "WPA3-Enterprise",
  8: "WAPI",
};

export function securityName(sec: number) {
  return SECURITY[sec] ?? "desconhecida";
}
