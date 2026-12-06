import type { DeckItem } from "@/components/action-deck";

// Itens do deck. Cada um tem `image` (png via require) ou `icon` (SF Symbol),
// e até 3 botões: left, right e down, com `icon` e/ou `title`.
// Os onPress ainda são provisórios.
export const items: DeckItem[] = [
  {
    key: "musica",
    title: "Música",
    icon: "music.note",
    actions: {
      left: { icon: "backward.fill", title: "Anterior", onPress: () => console.log("música: anterior") },
      right: { icon: "forward.fill", title: "Próxima", onPress: () => console.log("música: próxima") },
      down: { icon: "play.fill", title: "Tocar", onPress: () => console.log("música: tocar") },
    },
  },
  {
    key: "hub",
    // title: "Hub",
    image: require("../../assets/images/icon.png"),
    actions: {
      left: { title: "Info", onPress: () => console.log("hub: info") },
      right: { title: "Ajustes", onPress: () => console.log("hub: ajustes") },
      down: { icon: "arrow.up.right", title: "Abrir", onPress: () => console.log("hub: abrir") },
    },
  },
  {
    key: "luzes",
    title: "Luzes",
    icon: "lightbulb.fill",
    actions: {
      left: { icon: "moon.fill", title: "Desligar", onPress: () => console.log("luzes: desligar") },
      right: { icon: "sun.max.fill", title: "Ligar", onPress: () => console.log("luzes: ligar") },
      down: { icon: "sparkles", onPress: () => console.log("luzes: cena") },
    },
  },
  {
    key: "timer",
    title: "Timer",
    icon: "timer",
    actions: {
      left: { title: "-5 min", onPress: () => console.log("timer: -5") },
      right: { title: "+5 min", onPress: () => console.log("timer: +5") },
      down: { icon: "play.fill", title: "Iniciar", onPress: () => console.log("timer: iniciar") },
    },
  },
];
