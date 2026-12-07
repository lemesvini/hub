import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { DialStation } from "../api/types";
import { dialFrequency, PX_PER_MHZ } from "../dial/dial-position";
import { FM_MAX, FM_MIN, formatFrequency } from "../dial/frequency";
import type { RadioStatus } from "../radio-store";
import { useRadio } from "../use-radio";

const RADIUS = 50;

/**
 * Painel do rádio, no lugar do deck: frequência grande, estação e uma régua
 * de FM que desliza sob a agulha conforme o touchpad troca de estação.
 */
export function RadioPanel({ style, titleTop = 40 }: { style?: StyleProp<ViewStyle>; titleTop?: number }) {
  const { dial, current, status, error, loadingDial, scan } = useRadio();
  // Arrastando, mostra o que está sob a agulha (pode ser nenhuma estação).
  const shown = scan ? scan.station : current;
  const position = shown ? dial.findIndex((s) => s.stationuuid === shown.stationuuid) : -1;

  return (
    <View
      style={[
        {
          backgroundColor: "#000",
          borderRadius: RADIUS,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}>
      <View style={{ position: "absolute", top: titleTop, left: 0, right: 0, alignItems: "center", gap: 4 }}>
        <StatusLine status={status} error={error} />
        {shown && (
          <Text style={{ color: colors.tinta3, fontSize: 9 }}>
            {position >= 0 ? `${position + 1} / ${dial.length}` : "fora do dial"}
          </Text>
        )}
      </View>

      {current || scan ? (
        <NowTuned frequency={scan?.frequency ?? current!.frequency} station={shown} />
      ) : (
        <View style={{ alignItems: "center", gap: 8 }}>
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>
            {loadingDial ? "procurando estações…" : "dial vazio"}
          </Text>
          {!loadingDial && (
            <Text style={{ color: colors.tinta3, fontSize: 11 }}>deslize ↓ para buscar estações</Text>
          )}
        </View>
      )}

      <View style={{ position: "absolute", bottom: 26, left: 0, right: 0 }}>
        <DialStrip dial={dial} />
      </View>
    </View>
  );
}

const STATUS: Record<RadioStatus, { label: string; color: string }> = {
  off: { label: "desligado", color: colors.tinta2 },
  tuning: { label: "sintonizando…", color: colors.mostarda },
  playing: { label: "ao vivo", color: colors.verde },
  paused: { label: "pausado", color: colors.tinta2 },
  error: { label: "sem sinal", color: colors.rosa },
};

function StatusLine({ status, error }: { status: RadioStatus; error: string | null }) {
  const { label, color } = STATUS[status];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color, fontSize: 11, fontWeight: "500" }}>
        {status === "error" && error ? error.toLowerCase() : label}
      </Text>
    </View>
  );
}

function NowTuned({ frequency, station }: { frequency: number; station: DialStation | null }) {
  const meta = station
    ? [
        station.state || station.countrycode,
        station.codec && `${station.codec}${station.bitrate ? ` ${station.bitrate}` : ""}`,
        station.tags.split(",")[0],
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <View style={{ alignItems: "center", paddingHorizontal: 36, marginTop: -16 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
        <Text
          style={{
            // Entre estações o número apaga um pouco, como sem sinal.
            color: station ? "#fff" : colors.tinta2,
            fontSize: 72,
            fontWeight: "700",
            fontVariant: ["tabular-nums"],
          }}>
          {formatFrequency(frequency)}
        </Text>
        <Text style={{ color: colors.laranja, fontSize: 14, fontWeight: "700", marginBottom: 18 }}>FM</Text>
      </View>
      {/* Altura fixa: o número não sobe e desce quando o nome some. */}
      <Text numberOfLines={1} style={{ color: station ? "#fff" : colors.tinta2, fontSize: 15, fontWeight: "600" }}>
        {station ? station.name.trim() : "· · ·"}
      </Text>
      <Text numberOfLines={1} style={{ color: colors.tinta3, fontSize: 10, marginTop: 6 }}>
        {meta || " "}
      </Text>
    </View>
  );
}

// Régua de FM: um traço a cada 0.5 MHz, número nos pares. A régua anda e a
// agulha fica parada no centro.
const STRIP_HEIGHT = 56;
const TICKS = Array.from({ length: Math.round((FM_MAX - FM_MIN) / 0.5) + 1 }, (_, i) => FM_MIN + i * 0.5);

const xOf = (f: number) => (f - FM_MIN) * PX_PER_MHZ;

function DialStrip({ dial }: { dial: DialStation[] }) {
  const [width, setWidth] = useState(0);
  // Lido na thread de UI: segue o dedo sem passar pelo React.
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: width / 2 - (dialFrequency.value - FM_MIN) * PX_PER_MHZ }],
  }));

  return (
    <View style={{ height: STRIP_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View
          style={[{ position: "absolute", top: 0, left: 0, height: STRIP_HEIGHT, width: xOf(FM_MAX) }, animated]}>
          {/* Estações do dial, como pontinhos acima da régua. */}
          {dial.map((s) => (
            <View
              key={s.stationuuid}
              style={{
                position: "absolute",
                top: 4,
                left: xOf(s.frequency) - 2,
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.mostarda,
              }}
            />
          ))}
          {TICKS.map((f) => {
            const major = Number.isInteger(f) && f % 2 === 0;
            return (
              <View key={f} style={{ position: "absolute", top: 14, left: xOf(f) - 0.5, alignItems: "center" }}>
                <View style={{ width: 1, height: major ? 16 : 8, backgroundColor: major ? "#fff" : colors.tinta2 }} />
                {major && (
                  <Text style={{ position: "absolute", top: 22, width: 40, textAlign: "center", color: colors.tinta3, fontSize: 9 }}>
                    {f}
                  </Text>
                )}
              </View>
            );
          })}
        </Animated.View>
      )}
      {/* Agulha */}
      <View
        style={{
          position: "absolute",
          top: 8,
          left: "50%",
          marginLeft: -1,
          width: 2,
          height: 28,
          borderRadius: 1,
          backgroundColor: colors.laranja,
        }}
      />
    </View>
  );
}
