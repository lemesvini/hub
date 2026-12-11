import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "./marauder-store";

/** Estado da placa: conexão, modo, listas e eventos ao vivo. */
export function useMarauder() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

/** Só se a placa está conectada: não re-renderiza a cada evento que ela manda. */
export function useMarauderConnected() {
  return useSyncExternalStore(subscribe, isConnected);
}

function isConnected() {
  return getSnapshot().status === "connected";
}
