import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "./radio-store";

/** Estado do rádio: dial, estação sintonizada, status do stream. */
export function useRadio() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
