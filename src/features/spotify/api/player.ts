import { spotifyFetch } from "./client";
import type { Device, PlaybackState } from "./types";

// Endpoints de player da Web API. Todos os comandos exigem Spotify Premium.
// https://developer.spotify.com/documentation/web-api/reference/get-information-about-the-users-current-playback

/** null quando nenhum aparelho está tocando nada. */
export function getPlaybackState() {
  return spotifyFetch<PlaybackState>("/me/player", { query: { additional_types: "episode" } });
}

export async function getDevices() {
  const result = await spotifyFetch<{ devices: Device[] }>("/me/player/devices");
  return result?.devices ?? [];
}

export function play(deviceId?: string) {
  return spotifyFetch("/me/player/play", { method: "PUT", query: { device_id: deviceId } });
}

export function pause() {
  return spotifyFetch("/me/player/pause", { method: "PUT" });
}

export function next() {
  return spotifyFetch("/me/player/next", { method: "POST" });
}

export function previous() {
  return spotifyFetch("/me/player/previous", { method: "POST" });
}

export function seek(positionMs: number) {
  return spotifyFetch("/me/player/seek", {
    method: "PUT",
    query: { position_ms: Math.round(positionMs) },
  });
}

/** Passa a reprodução para outro aparelho (só um id é aceito). */
export function transferPlayback(deviceId: string, startPlaying = true) {
  return spotifyFetch("/me/player", {
    method: "PUT",
    body: { device_ids: [deviceId], play: startPlaying },
  });
}
