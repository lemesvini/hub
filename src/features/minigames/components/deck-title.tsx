import { Image } from "expo-image";

const header = require("../../../../assets/games-header.png");

/** Logo do topo do deck (imagem exportada do Figma, em @2x). */
export function MinigamesTitle() {
  return <Image source={header} style={{ width: 383 / 2, height: 105 / 2 }} contentFit="contain" />;
}
