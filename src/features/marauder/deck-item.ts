import type { DeckItem } from "@/components/action-deck";
import { MarauderTitle } from "./components/deck-title";
import { openMarauder } from "./menu/menu";

/** Item do deck. Sem botões: o toque abre o menu e conecta na placa. */
export const marauderItem: DeckItem = {
  key: "marauder",
  title: MarauderTitle,
  description: "firmware: MARAUDER-ESP32",
  image: require("../../../assets/esp32-girando.gif"),
  imageScale: 1.15,
  onPress: openMarauder,
};
