import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { View } from "react-native";
import { useSpotifyLoggedIn } from "../player/use-player";

const MODULE_VERSION = "1.2.0";
// Mesma largura do logo, pra alinhar as pontas.
const WIDTH = 361 / 2;

const header = require("../../../../assets/player-header.png");

/** Logo do topo do deck (imagem exportada do Figma, em @2x). */
export function PlayerTitle() {
  return <Image source={header} style={{ width: 361 / 2, height: 93 / 2 }} contentFit="contain" />;
}

/** Rodapé: status da sessão à esquerda, versão do módulo à direita. */
export function PlayerDescription() {
  const loggedIn = useSpotifyLoggedIn();
  const statusColor = loggedIn ? colors.verde : colors.tinta2;
  return (
    <View style={{ width: WIDTH, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: statusColor }} />
        <Text style={{ color: statusColor, fontSize: 9 }}>{loggedIn ? "connected" : "disconnected"}</Text>
      </View>
      <Text style={{ color: colors.tinta3, fontSize: 9 }}>v-{MODULE_VERSION}</Text>
    </View>
  );
}
