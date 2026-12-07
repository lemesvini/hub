import Storage from "expo-sqlite/kv-store";
import type { Station } from "./api/types";

// As estações do dial ficam salvas inteiras, pra o rádio ligar sem rede de
// busca: só o stream precisa de internet.
const DIAL = "radio.dial";
const LAST = "radio.last";
const SEEDED = "radio.seeded";

export function loadDial(): Station[] {
  try {
    return JSON.parse(Storage.getItemSync(DIAL) ?? "[]") as Station[];
  } catch {
    return [];
  }
}

export function saveDial(stations: Station[]) {
  Storage.setItemSync(DIAL, JSON.stringify(stations));
}

export function loadLastTuned(): Station | null {
  try {
    return JSON.parse(Storage.getItemSync(LAST) ?? "null") as Station | null;
  } catch {
    return null;
  }
}

export function saveLastTuned(station: Station) {
  Storage.setItemSync(LAST, JSON.stringify(station));
}

/** O dial já foi preenchido com as mais ouvidas uma vez. */
export function wasSeeded() {
  return Storage.getItemSync(SEEDED) === "1";
}

export function markSeeded() {
  Storage.setItemSync(SEEDED, "1");
}
