import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, View } from "react-native";
import type { Station } from "../api/types";
import { formatFrequency, frequencyOf } from "../dial/frequency";

const LOGO = 44;

type Props = {
  station: Station;
  onDial: boolean;
  onAir: boolean;
  onPress: () => void;
  onToggleDial: () => void;
};

/** Toque na linha sintoniza; o botão da direita põe/tira do dial. */
export function StationRow({ station, onDial, onAir, onPress, onToggleDial }: Props) {
  const meta = [
    `${formatFrequency(frequencyOf(station))} FM`,
    station.state || station.countrycode,
    station.codec && `${station.codec}${station.bitrate ? ` ${station.bitrate}` : ""}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        opacity: pressed ? 0.5 : 1,
      })}>
      <Logo url={station.favicon} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={{ color: onAir ? colors.laranja : colors.tinta, fontSize: 14, fontWeight: "600" }}>
          {station.name.trim()}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {onAir && <SymbolView name="waveform" size={11} tintColor={colors.laranja} />}
          <Text numberOfLines={1} style={{ color: colors.tinta2, fontSize: 11, flexShrink: 1 }}>
            {meta}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={onDial ? "Tirar do dial" : "Pôr no dial"}
        onPress={onToggleDial}
        hitSlop={8}
        style={({ pressed }) => ({
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: onDial ? colors.tinta : "transparent",
          borderWidth: onDial ? 0 : 1.5,
          borderColor: colors.tinta,
          opacity: pressed ? 0.6 : 1,
        })}>
        <SymbolView
          name={onDial ? "checkmark" : "plus"}
          size={14}
          weight="bold"
          tintColor={onDial ? colors.papel : colors.tinta}
        />
      </Pressable>
    </Pressable>
  );
}

// Logo da estação por cima do ícone genérico: se não carregar, fica o ícone.
// Só https: o iOS bloqueia imagem em http.
function Logo({ url }: { url: string }) {
  return (
    <View
      style={{
        width: LOGO,
        height: LOGO,
        borderRadius: 12,
        borderCurve: "continuous",
        overflow: "hidden",
        backgroundColor: colors.areia,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <SymbolView name="radio" size={20} tintColor={colors.tinta2} />
      {url.startsWith("https://") && (
        <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      )}
    </View>
  );
}

export function StationSeparator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
