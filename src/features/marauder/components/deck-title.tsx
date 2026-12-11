import { Image } from "expo-image";

const header = require("../../../../assets/esp32-header.png");

const WIDTH = 180;

/** Logo do topo do deck (imagem exportada do Figma). */
export function MarauderTitle() {
  return <Image source={header} style={{ width: WIDTH, height: (WIDTH * 67) / 200 }} contentFit="contain" />;
}
