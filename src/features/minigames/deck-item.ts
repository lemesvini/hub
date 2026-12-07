import type { DeckItem } from "@/components/action-deck";
import { MinigamesTitle } from "./components/deck-title";
import { games } from "./games";
import { openMinigames } from "./minigames-store";

/** Item do deck. Sem botões: o toque liga o console. */
export const minigamesItem: DeckItem = {
  key: "minigames",
  title: MinigamesTitle,
  description: games.length === 1 ? "1 jogo" : `${games.length} jogos`,
  image: require("../../../assets/controle-ps2-girando.gif"),
  imageScale: 1.35,
  imageOffsetY: 24,
  // O controle sobe até sumir; só então o console abre.
  liftOnPress: true,
  onPress: openMinigames,
};
