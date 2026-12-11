import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { Redirect } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { modeName, securityName, type Ap, type ListItems, type ListKind } from "../link/protocol";
import { connectBoard, disconnectBoard, refreshList, runCommand } from "../marauder-store";
import { useMarauder } from "../use-marauder";

const LIST_KINDS: ListKind[] = ["aps", "stations", "probes", "ips"];
const COMMANDS = ["ping", "scan", "stop", "channel -s 1", "sniffbeacon", "sniffprobe", "sniffbt"];

/** Só em desenvolvimento: mostra o store inteiro e dispara as ações. */
export function MarauderDebugScreen() {
  const insets = useSafeAreaInsets();
  const marauder = useMarauder();
  const [last, setLast] = useState("—");
  const [input, setInput] = useState("");

  if (!__DEV__) return <Redirect href="/" />;

  const { bluetooth, status, device, mode, temperature, motion, error, lists, beacons } = marauder;
  const connected = status === "connected";
  const strongest = lists.aps?.complete ? strongestIndex(lists.aps.items) : null;

  const track = async (label: string, action: () => Promise<boolean>) => {
    setLast(`${label}…`);
    const ok = await action();
    setLast(`${ok ? "✓" : "✗"} ${label}`);
  };

  const run = (cmd: string) => void track(cmd, () => runCommand(cmd));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 24 }}
      keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Marauder · debug" />

      <View style={{ gap: 10 }}>
        <Line label="Bluetooth" value={bluetooth} />
        <Line label="Conexão" value={status} />
        <Line label="Placa" value={device ? `${device.name ?? "sem nome"} · ${device.id.slice(0, 8)}` : "—"} />
        <Line label="Modo" value={mode === null ? "—" : modeName(mode)} />
        <Line label="Temperatura" value={temperature === null ? "—" : `${temperature.toFixed(1)} °C`} />
        <Line
          label="Movimento"
          value={motion ? `${motion.state} · ${motion.motion} · confiança ${motion.reliability}` : "—"}
        />
        <Line label="Último comando" value={last} />
        {error && (
          <Text style={{ color: colors.laranja, fontSize: 13 }}>
            [{error.code}] {error.message}
          </Text>
        )}
        <Row>
          <Button label="Conectar" onPress={connectBoard} disabled={status !== "disconnected"} />
          <Button label="Desconectar" onPress={disconnectBoard} disabled={status === "disconnected"} />
          {bluetooth === "unauthorized" && (
            <Button label="Abrir Ajustes" onPress={() => void Linking.openSettings()} />
          )}
        </Row>
      </View>

      <View style={{ gap: 10 }}>
        <Row>
          {COMMANDS.map((cmd) => (
            <Button key={cmd} label={cmd} onPress={() => run(cmd)} disabled={!connected} />
          ))}
          <Button
            label="csimotion"
            onPress={() => run(`csimotion start ${strongest}`)}
            disabled={!connected || strongest === null}
          />
        </Row>
        <Row>
          {LIST_KINDS.map((kind) => (
            <Button
              key={kind}
              label={`get ${kind}`}
              onPress={() => void track(`get ${kind}`, () => refreshList(kind))}
              disabled={!connected}
            />
          ))}
        </Row>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Outro comando"
          placeholderTextColor={colors.tinta3}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          style={{
            fontFamily: fontByWeight["400"],
            fontSize: 15,
            color: colors.tinta,
            backgroundColor: "#fff",
            borderRadius: 12,
            padding: 14,
          }}
        />
        <Row>
          <Button label="Enviar" onPress={() => run(straightQuotes(input.trim()))} disabled={!connected || !input.trim()} />
        </Row>
      </View>

      {beacons.length > 0 && (
        <Section title={`Beacons (${beacons.length})`}>
          {beacons.map((b) => (
            <Line key={b.bssid} label={b.ssid || "(oculta)"} value={`canal ${b.ch} · ${b.rssi} dBm`} />
          ))}
        </Section>
      )}

      {LIST_KINDS.map((kind) => {
        const list = lists[kind];
        if (!list) return null;
        const time = new Date(list.updatedAt).toLocaleTimeString("pt-BR");
        return (
          <Section key={kind} title={`${kind} (${list.items.length})`}>
            <Text style={{ color: list.complete ? colors.tinta2 : colors.laranja, fontSize: 12 }}>
              {list.complete ? "completa" : "INCOMPLETA"} · {time}
            </Text>
            {list.items.map((item, i) => (
              <Text key={i} style={{ color: colors.tinta, fontSize: 12, lineHeight: 18 }}>
                {describe(item)}
              </Text>
            ))}
          </Section>
        );
      })}
    </ScrollView>
  );
}

function strongestIndex(aps: Ap[]): number | null {
  if (!aps.length) return null;
  return aps.reduce((best, ap, i) => (ap.rssi > aps[best].rssi ? i : best), 0);
}

function describe(item: ListItems[ListKind]): string {
  if (typeof item === "string") return item;
  if ("bssid" in item) return `${item.ssid || "(oculta)"} · canal ${item.ch} · ${item.rssi} dBm · ${securityName(item.sec)}`;
  if ("mac" in item) return `${item.mac} · rede ${item.ap} · ${item.packets} pacotes`;
  return `${item.ssid || "(vazio)"} · ${item.requests}x`;
}

/** O teclado do iPhone troca " por “ ”, e aí o Marauder não entende as aspas. */
function straightQuotes(text: string) {
  return text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.tinta, fontSize: 18, fontWeight: "700" }}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ color: colors.tinta2, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.tinta, fontSize: 13, flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: colors.tinta,
        opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
      })}>
      <Text style={{ color: colors.papel, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
