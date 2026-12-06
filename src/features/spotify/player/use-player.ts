import { useEffect, useState, useSyncExternalStore } from "react";
import { getSnapshot as getSession, subscribe as subscribeSession } from "../auth/session-store";
import { currentProgress, getSnapshot, subscribe } from "./player-store";

/** Estado do player: o que está tocando, em qual aparelho, fila e erros. */
export function usePlayer() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

/** true com uma sessão do Spotify salva no Keychain. */
export function useSpotifyLoggedIn() {
  return useSyncExternalStore(subscribeSession, getSession) !== null;
}

/** Progresso em ms, avançando sozinho entre as sincronizações. */
export function useProgress(intervalMs = 500) {
  const player = usePlayer();
  const [now, setNow] = useState(Date.now);
  const playing = player.playback?.is_playing ?? false;

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [playing, intervalMs]);

  // Sem `now` mais novo que a sincronização, o tempo decorrido ficaria negativo.
  return currentProgress(player, Math.max(now, player.syncedAt));
}
