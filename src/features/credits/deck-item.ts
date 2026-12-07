import type { DeckItem } from "@/components/action-deck";
import { openCredits } from "./credits-store";

/** Item do deck. Sem botões: o toque sobe o refletor e os créditos passam no deck. */
export const creditsItem: DeckItem = {
  key: "credits",
  image: require("../../../assets/refletor-girando-hq.png"),
  imageScale: 1.6,
  liftOnPress: true,
  onPress: openCredits,
};
