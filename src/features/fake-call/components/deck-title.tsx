import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { clearIfFired, defaultCallerOf, useFakeCall } from "../fake-call-store";
import type { ActiveCall } from "../types";

const WIDTH = 220;

const header = require("../../../../assets/caller-header.png");

/** Logo do topo do deck (imagem exportada do Figma, em @2x). */
export function FakeCallTitle() {
  return <Image source={header} style={{ width: 264 / 2, height: 87 / 2 }} contentFit="contain" />;
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

/** Rodapé: contagem até tocar, ou o contato padrão. */
const row = { maxWidth: WIDTH, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 } as const;

function StatusLine({ label, color }: { label: string; color: string }) {
  return (
    <View style={row}>
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text numberOfLines={1} style={{ color, fontSize: 9, flexShrink: 1, fontVariant: ["tabular-nums"] }}>
        {label}
      </Text>
    </View>
  );
}

/** Monta de novo a cada chamada (key = id): o relógio já nasce na hora certa. */
function Countdown({ active }: { active: ActiveCall }) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      clearIfFired();
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return <StatusLine label={`${active.callerName} liga em ${formatCountdown(active.fireAt - now)}`} color={colors.verde} />;
}

export function FakeCallDescription() {
  const fakeCall = useFakeCall();
  const { active, busy } = fakeCall;

  if (busy) return <StatusLine label="agendando…" color={colors.mostarda} />;
  if (active) return <Countdown key={active.id} active={active} />;

  const caller = defaultCallerOf(fakeCall);
  return (
    <View style={row}>
      <SymbolView name="person.crop.circle.fill" size={9} tintColor={colors.tinta2} />
      <Text numberOfLines={1} style={{ color: colors.tinta2, fontSize: 9, flexShrink: 1 }}>
        {caller ? (
          <>
            <Text style={{ color: "#fff", fontWeight: "600" }}>{caller.name}</Text> is the default contact
          </>
        ) : (
          "no default contact"
        )}
      </Text>
    </View>
  );
}
