import { Image } from "expo-image";

const header = require("../../../../assets/memos-header.png");
const footer = require("../../../../assets/with-transcriber.png");

// As imagens foram exportadas do Figma em @2x: metade dos pixels, em pt.

/** Logo do topo do deck. */
export function VoiceMemosTitle() {
  return <Image source={header} style={{ width: 340 / 2, height: 98 / 2 }} contentFit="contain" />;
}

/** Rodapé: with [TRANSCRIBER]. */
export function VoiceMemosDescription() {
  return <Image source={footer} style={{ width: 309 / 2, height: 29 / 2 }} contentFit="contain" />;
}
