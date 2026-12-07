import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { View } from "react-native";
import { formatFrequency } from "../dial/frequency";
import { useRadio } from "../use-radio";

const WIDTH = 220;

const header = require("../../../../assets/radio-header.png");

/** Logo do topo do deck (imagem exportada do Figma, em @2x). */
export function RadioTitle() {
  return <Image source={header} style={{ width: 267 / 2, height: 91 / 2 }} contentFit="contain" />;
}

/** Rodapé: o que está tocando (ou "off"), centralizado. */
export function RadioDescription() {
  const { current, status } = useRadio();
  const on = status === "playing" || status === "tuning";
  const color = status === "playing" ? colors.verde : on ? colors.mostarda : colors.tinta2;
  const label = on && current ? `${formatFrequency(current.frequency)} · ${current.name.trim()}` : "off";

  return (
    <View style={{ maxWidth: WIDTH, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}>
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text numberOfLines={1} style={{ color, fontSize: 9, flexShrink: 1 }}>
        {label}
      </Text>
    </View>
  );
}
