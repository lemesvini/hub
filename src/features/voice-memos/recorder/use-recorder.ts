import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "./recorder-store";

/** Estado da gravação: status, duração e transcrição ao vivo. */
export function useRecorder() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
