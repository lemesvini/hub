import { useSyncExternalStore } from "react";
import type { ListKind } from "../link/protocol";

/** Varreduras que têm tela própria (ver LIVE em menu.ts). */
export type LiveKind =
  | "scan"
  | "beacons"
  | "probes"
  | "deauth"
  | "eapol"
  | "sae"
  | "pwn"
  | "pine"
  | "multi"
  | "drones"
  | "raw"
  | "monitor"
  | "channels"
  | "signal"
  | "ping"
  | "arp";

/** Para que se está escolhendo um item da lista. */
export type Pick = "motion" | "fox" | "count";

/** Telas que não precisam de mais nada além do nome. */
export type MenuId = "root" | "wifi" | "sniffers" | "scanners" | "lists" | "general" | "channel" | "device";

export type Screen =
  | { id: MenuId }
  | { id: "live"; live: LiveKind }
  | { id: "list"; kind: ListKind; pick?: Pick }
  /** Rede ou aparelho? */
  | { id: "target"; pick: "fox" | "count" }
  /** Seguindo um alvo; `count` mostra os pacotes em vez do sinal. */
  | { id: "hunt"; cmd: string; name: string; pick: "fox" | "count" }
  /** `index`: posição da rede na lista `aps` da placa. */
  | { id: "ap"; index: number }
  | { id: "motion"; index: number };

/** `cursor` null = ainda não mexeu: fica na primeira linha que não é "Back". */
type Entry = { screen: Screen; cursor: number | null };

export type MenuState = {
  /** O menu está no lugar do deck. */
  open: boolean;
  /** Mostrando o logo enquanto conecta. */
  booting: boolean;
  /** Caminho até a tela atual (a última). */
  stack: Entry[];
  /** Pedindo uma lista à placa. */
  loading: boolean;
  /** Aviso curto no rodapé. */
  note: string | null;
  /** Canal escolhido no menu. */
  channel: number;
};

const ROOT: Entry = { screen: { id: "root" }, cursor: null };

let state: MenuState = { open: false, booting: false, stack: [ROOT], loading: false, note: null, channel: 1 };

const listeners = new Set<() => void>();

export function setMenu(patch: Partial<MenuState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getMenu = () => state;

export function useMarauderMenu() {
  return useSyncExternalStore(subscribe, getMenu);
}

export function resetMenu(open: boolean) {
  setMenu({ open, booting: open, stack: [ROOT], loading: false, note: null });
}

export function topEntry({ stack }: MenuState): Entry {
  return stack[stack.length - 1];
}

export function pushScreen(screen: Screen) {
  setMenu({ stack: [...state.stack, { screen, cursor: null }], note: null });
}

export function popScreen() {
  if (state.stack.length > 1) setMenu({ stack: state.stack.slice(0, -1), note: null });
}

export function setCursor(cursor: number) {
  setMenu({ stack: [...state.stack.slice(0, -1), { ...topEntry(state), cursor }] });
}
