import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { defaultCallerOf, useFakeCall } from "../fake-call-store";
import { MAX_MINUTES, MIN_MINUTES, PX_PER_MIN, timerMinutes } from "../timer-dial";

const RADIUS = 50;

/**
 * Seletor do timer, no lugar do deck: minutos grandes e uma régua que desliza
 * sob a agulha conforme o touchpad arrasta. Mesmo desenho do dial do rádio.
 */
export function TimerPanel({ style, titleTop = 40 }: { style?: StyleProp<ViewStyle>; titleTop?: number }) {
  const fakeCall = useFakeCall();
  const { pickerValue, active } = fakeCall;
  const caller = defaultCallerOf(fakeCall);

  return (
    <View
      style={[
        { backgroundColor: "#000", borderRadius: RADIUS, overflow: "hidden", alignItems: "center", justifyContent: "center" },
        style,
      ]}>
      <View style={{ position: "absolute", top: titleTop, left: 0, right: 0, alignItems: "center", gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <SymbolView name="person.crop.circle.fill" size={11} tintColor={colors.verde} />
          <Text style={{ color: colors.verde, fontSize: 11, fontWeight: "500" }}>
            {caller ? `${caller.name} liga em` : "sem contato padrão"}
          </Text>
        </View>
        {active && <Text style={{ color: colors.tinta3, fontSize: 9 }}>substitui a chamada agendada</Text>}
      </View>

      <View style={{ alignItems: "center", marginTop: -16 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
          <Text style={{ color: "#fff", fontSize: 72, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {pickerValue}
          </Text>
          <Text style={{ color: colors.laranja, fontSize: 14, fontWeight: "700", marginBottom: 18 }}>MIN</Text>
        </View>
        <Text style={{ color: colors.tinta3, fontSize: 10, marginTop: 6 }}>toque para agendar · ↑ voltar</Text>
      </View>

      <View style={{ position: "absolute", bottom: 26, left: 0, right: 0 }}>
        <MinuteStrip />
      </View>
    </View>
  );
}

// Régua: um traço por minuto, número a cada 5. A régua anda e a agulha fica no centro.
const STRIP_HEIGHT = 56;
const TICKS = Array.from({ length: MAX_MINUTES - MIN_MINUTES + 1 }, (_, i) => MIN_MINUTES + i);

const xOf = (m: number) => (m - MIN_MINUTES) * PX_PER_MIN;

function MinuteStrip() {
  const [width, setWidth] = useState(0);
  // Lido na thread de UI: segue o dedo sem passar pelo React.
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: width / 2 - (timerMinutes.value - MIN_MINUTES) * PX_PER_MIN }],
  }));

  return (
    <View style={{ height: STRIP_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View
          style={[{ position: "absolute", top: 0, left: 0, height: STRIP_HEIGHT, width: xOf(MAX_MINUTES) }, animated]}>
          {TICKS.map((m) => {
            const major = m === 1 || m % 5 === 0;
            return (
              <View key={m} style={{ position: "absolute", top: 14, left: xOf(m) - 0.5, alignItems: "center" }}>
                <View style={{ width: 1, height: major ? 16 : 8, backgroundColor: major ? "#fff" : colors.tinta2 }} />
                {major && (
                  <Text
                    style={{ position: "absolute", top: 22, width: 40, textAlign: "center", color: colors.tinta3, fontSize: 9 }}>
                    {m}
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
