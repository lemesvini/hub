import type { DialStation, Station } from "../api/types";

// Faixa de FM. Rádio online não tem frequência; quando o nome traz uma
// ("Jovem Pan 100.9 FM"), ela vale. Senão a estação ganha uma fixa, tirada
// do próprio uuid: sempre cai no mesmo lugar do dial.
export const FM_MIN = 87.5;
export const FM_MAX = 108;

// Frequências "inventadas": 88.1 a 107.9, de 0.2 em 0.2 (100 posições).
const SLOT_FIRST = 88.1;
const SLOT_STEP = 0.2;
const SLOTS = 100;

// Número entre 87.5 e 107.9 com uma casa, sem dígito colado antes ou depois.
const IN_NAME = /(?:^|[^\d.,])(8[7-9]|9\d|10[0-7])[.,](\d)(?![\d.,])/;

const round1 = (n: number) => Math.round(n * 10) / 10;

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Frequência da estação: a do nome, ou uma fixa derivada do uuid. */
export function frequencyOf(station: Station) {
  const match = IN_NAME.exec(station.name);
  if (match) {
    const f = Number(`${match[1]}.${match[2]}`);
    if (f >= FM_MIN && f <= FM_MAX) return f;
  }
  return round1(SLOT_FIRST + (hash(station.stationuuid) % SLOTS) * SLOT_STEP);
}

/**
 * Põe as estações no dial, em ordem de frequência. Duas no mesmo lugar: a
 * segunda anda 0.2 pra frente (dá a volta no fim da faixa).
 */
export function buildDial(stations: Station[]): DialStation[] {
  const sorted = stations
    .map((s) => ({ ...s, frequency: frequencyOf(s) }))
    .sort((a, b) => a.frequency - b.frequency || a.stationuuid.localeCompare(b.stationuuid));

  const taken = new Set<number>();
  for (const station of sorted) {
    let f = station.frequency;
    while (taken.has(f)) {
      f = round1(f + SLOT_STEP);
      if (f > FM_MAX) f = SLOT_FIRST;
    }
    taken.add(f);
    station.frequency = f;
  }
  return sorted.sort((a, b) => a.frequency - b.frequency);
}

export function formatFrequency(f: number) {
  return f.toFixed(1);
}
