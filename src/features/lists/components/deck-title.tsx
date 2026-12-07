import { Image } from "expo-image";

const header = require("../../../../assets/list-header.png");

// Exportada pequena (237×95 px): mostrada um pouco maior, na largura do logo
// dos voice memos (170 pt).
const HEADER_SCALE = 0.72;

/** Logo do topo do deck: HUBBY ASSISTANT / LISTS. */
export function ListsTitle() {
  return <Image source={header} style={{ width: 237 * HEADER_SCALE, height: 95 * HEADER_SCALE }} contentFit="contain" />;
}
