import { useSyncExternalStore } from "react";

/** `open`: os créditos estão no lugar do deck. */
let state = { open: false };
const listeners = new Set<() => void>();

function setOpen(open: boolean) {
  state = { open };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;

export function useCredits() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export const openCredits = () => setOpen(true);
export const closeCredits = () => setOpen(false);
