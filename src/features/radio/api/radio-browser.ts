import type { Station } from "./types";

// Radio Browser (api.radio-browser.info): diretório aberto de rádios online.
// Não há um servidor fixo: a lista de espelhos muda. Sem DNS no app, a doc
// manda pedir /json/servers e, se um falhar, tentar o próximo.
const ENTRY = "all.api.radio-browser.info";
const USER_AGENT = "hub/1.1";
const TIMEOUT_MS = 8000;

let servers: string[] | null = null;

function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

async function get(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function getServers() {
  if (servers) return servers;
  try {
    const list = (await get(`https://${ENTRY}/json/servers`)) as { name: string }[];
    const names = shuffle([...new Set(list.map((s) => s.name))]);
    // O endereço "all" também responde (DNS round-robin): fica de reserva.
    servers = [...names, ENTRY];
    return servers;
  } catch {
    return [ENTRY]; // sem cache: tenta descobrir de novo na próxima
  }
}

async function request<T>(path: string, params: Record<string, string | number | boolean> = {}) {
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString();
  let lastError: unknown;
  for (const host of await getServers()) {
    try {
      return (await get(`https://${host}${path}${query ? `?${query}` : ""}`)) as T;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn("[radio] radio-browser:", lastError);
  throw new Error("Não foi possível falar com o Radio Browser.");
}

export type SearchOptions = {
  /** ISO 3166-1 alpha-2 (ex.: "BR"); vazio = mundo todo. */
  countrycode?: string;
  limit?: number;
};

function baseParams({ countrycode, limit = 40 }: SearchOptions) {
  return {
    hidebroken: true,
    order: "clickcount",
    reverse: true,
    limit,
    ...(countrycode ? { countrycode } : {}),
  };
}

/** As mais ouvidas agora (cliques nas últimas 24h). */
export function topStations(options: SearchOptions = {}) {
  return request<Station[]>("/json/stations/search", baseParams(options));
}

/**
 * Busca pelo nome e pela tag ao mesmo tempo ("rock" acha as que têm rock no
 * nome e as marcadas como rock), sem repetir, mais ouvidas primeiro.
 */
export async function searchStations(term: string, options: SearchOptions = {}) {
  const params = baseParams({ limit: 30, ...options });
  const [byName, byTag] = await Promise.all([
    request<Station[]>("/json/stations/search", { ...params, name: term }),
    request<Station[]>("/json/stations/search", { ...params, tag: term.toLowerCase() }).catch(() => []),
  ]);
  const seen = new Set<string>();
  return [...byName, ...byTag]
    .filter((s) => !seen.has(s.stationuuid) && seen.add(s.stationuuid))
    .sort((a, b) => b.clickcount - a.clickcount);
}

/**
 * A doc pede pra chamar sempre que o usuário começa a tocar uma estação:
 * alimenta o ranking de mais ouvidas. Falhar aqui não importa.
 */
export function countClick(stationuuid: string) {
  request(`/json/url/${stationuuid}`).catch(() => {});
}
