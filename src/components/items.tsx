import type { DeckItem } from "@/components/action-deck";
import { creditsItem } from "@/features/credits";
import { useFakeCallItem } from "@/features/fake-call";
import { hubbyItem } from "@/features/hubby";
import { useListsItem } from "@/features/lists";
import { minigamesItem } from "@/features/minigames";
import { useRadioItem } from "@/features/radio";
import { useSpotifyItem } from "@/features/spotify";
import { voiceMemosItem } from "@/features/voice-memos";

// Itens do deck. Cada um tem `image` (png/gif via require) ou `icon` (SF Symbol),
// `title` (topo) e `description` (base) opcionais — texto ou componente —
// e de 0 a 3 botões em `buttons`. Cada botão diz sua `position`
// ("left" | "right" | "down") e tem `icon` e/ou `title`.
// É um hook porque alguns itens mudam com o estado (ex.: Login → Sair).
export function useDeckItems(): DeckItem[] {
  return [hubbyItem, voiceMemosItem, useListsItem(), useSpotifyItem(), useRadioItem(), useFakeCallItem(), minigamesItem, creditsItem];
}

// // Os onPress destes ainda são provisórios.
// const placeholders: DeckItem[] = [
//   {
//     key: "musica",
//     title: "Música",
//     icon: "music.note",
//     buttons: [
//       { position: "left", icon: "backward.fill", title: "Anterior", onPress: () => console.log("música: anterior") },
//       { position: "right", icon: "forward.fill", title: "Próxima", onPress: () => console.log("música: próxima") },
//       { position: "down", icon: "play.fill", title: "Tocar", onPress: () => console.log("música: tocar") },
//     ],
//   },
//   {
//     key: "hub",
//     // title: "Hub",
//     image: require("../../assets/hubIcon.png"),
//     buttons: [
//       { position: "left", title: "Info", onPress: () => console.log("hub: info") },
//       { position: "right", title: "Ajustes", onPress: () => console.log("hub: ajustes") },
//       { position: "down", icon: "arrow.up.right", title: "Abrir", onPress: () => console.log("hub: abrir") },
//     ],
//   },
//   {
//     key: "luzes",
//     title: "Luzes",
//     icon: "lightbulb.fill",
//     buttons: [
//       { position: "left", icon: "moon.fill", title: "Desligar", onPress: () => console.log("luzes: desligar") },
//       { position: "right", icon: "sun.max.fill", title: "Ligar", onPress: () => console.log("luzes: ligar") },
//       { position: "down", icon: "sparkles", onPress: () => console.log("luzes: cena") },
//     ],
//   },
//   {
//     key: "timer",
//     title: "Timer",
//     icon: "timer",
//     buttons: [
//       { position: "left", title: "-5 min", onPress: () => console.log("timer: -5") },
//       { position: "right", title: "+5 min", onPress: () => console.log("timer: +5") },
//       { position: "down", icon: "play.fill", title: "Iniciar", onPress: () => console.log("timer: iniciar") },
//     ],
//   },
// ];
