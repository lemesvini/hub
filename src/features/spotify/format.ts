import type { SFSymbol } from "expo-symbols";
import type { PlayableItem } from "./api/types";

/** 83_000 → "1:23" */
export function formatTime(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** Capa maior disponível (o Spotify manda da maior pra menor). */
export function coverOf(item: PlayableItem | null | undefined) {
  if (!item) return undefined;
  const images = item.type === "track" ? item.album.images : item.images.length ? item.images : item.show.images;
  return images[0]?.url;
}

/** Linha de baixo do título: artistas · álbum, ou programa do podcast. */
export function subtitleOf(item: PlayableItem) {
  if (item.type === "episode") return item.show.name;
  const artists = item.artists.map((a) => a.name).join(", ");
  return item.album.name ? `${artists} · ${item.album.name}` : artists;
}

// O Spotify manda o tipo com maiúscula ("Computer", "Smartphone"…).
const DEVICE_ICONS: Record<string, SFSymbol> = {
  computer: "laptopcomputer",
  smartphone: "iphone",
  tablet: "ipad",
  speaker: "hifispeaker.fill",
  tv: "tv",
  automobile: "car.fill",
};

export function deviceIcon(type: string): SFSymbol {
  return DEVICE_ICONS[type.toLowerCase()] ?? "hifispeaker.2.fill";
}
