import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef } from "react";
import { FlatList, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { modeName } from "../link/protocol";
import type { Fox, MarauderState, MarauderStatus, Motion } from "../marauder-store";
import { endBoot, selectRow, viewOf, type Row } from "../menu/menu";
import { topEntry, useMarauderMenu } from "../menu/menu-store";
import { useMarauder } from "../use-marauder";
import { MarauderBoot } from "./marauder-boot";

const RADIUS = 50;
const ROW_HEIGHT = 34;
const PADDING = 20;

// Dynamic Island do iPhone 15. Ela termina ISLAND_GAP acima do título.
const ISLAND_WIDTH = 126;
const ISLAND_HEIGHT = 37;
const ISLAND_GAP = 4;

/**
 * Menu do Marauder no lugar do deck: barra de status, título e linhas
 * coloridas; a selecionada fica invertida, como no display original.
 */
export function MarauderPanel({ style, titleTop = 40 }: { style?: StyleProp<ViewStyle>; titleTop?: number }) {
  const menu = useMarauderMenu();
  const marauder = useMarauder();
  const { title, message, rows, cursor } = viewOf(menu, marauder);
  const { screen } = topEntry(menu);
  const connected = marauder.status === "connected";

  const list = useRef<FlatList<Row>>(null);
  // Cada tela começa do topo.
  const listKey = `${menu.stack.length}-${screen.id}-${connected}`;

  // Deixa a linha selecionada no meio, quando a lista não cabe inteira.
  const height = useRef(0);
  const scrollToRow = (index: number, animated: boolean) =>
    list.current?.scrollToOffset({ offset: Math.max(0, index * ROW_HEIGHT - (height.current - ROW_HEIGHT) / 2), animated });

  useEffect(() => {
    if (height.current) scrollToRow(cursor, true);
  }, [cursor]);

  const panelStyle: StyleProp<ViewStyle> = [{ backgroundColor: "#000", borderRadius: RADIUS, overflow: "hidden" }, style];

  if (menu.booting) {
    const waiting = marauder.status === "connecting" || marauder.status === "searching";
    return (
      <View style={panelStyle}>
        <MarauderBoot waiting={waiting} message={message} onDone={endBoot} />
      </View>
    );
  }

  return (
    <View style={panelStyle}>
      <Animated.View entering={FadeIn.duration(180)} style={{ flex: 1, paddingTop: titleTop }}>
        <StatusBar marauder={marauder} top={titleTop - ISLAND_GAP - ISLAND_HEIGHT} />
        <View style={{ height: 1, backgroundColor: "#333", marginTop: -4, marginBottom: 8, marginHorizontal: PADDING + 10 }} />
        <Text
          numberOfLines={1}
          style={{ color: "#fff", fontSize: 15, fontWeight: "700", marginHorizontal: PADDING + 10, marginTop: 10, marginBottom: 8 }}>
          {title}
        </Text>

        {message && (
          <Text style={{ color: colors.mostarda, fontSize: 13, lineHeight: 20, marginHorizontal: PADDING + 10, marginVertical: 12 }}>
            {message}
          </Text>
        )}
        {connected && screen.id === "motion" && <MotionMeter motion={marauder.motion} />}
        {connected && screen.id === "hunt" && <FoxMeter fox={marauder.fox} packets={screen.pick === "count"} />}
        {connected && screen.id === "live" && (screen.live === "raw" || screen.live === "monitor") && (
          <PacketMeter packets={marauder.packets} />
        )}
        {connected && screen.id === "live" && screen.live === "channels" && <ChannelMeter channels={marauder.channels} />}

        <FlatList
          key={listKey}
          ref={list}
          data={rows}
          extraData={cursor}
          keyExtractor={(row) => row.key}
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
          renderItem={({ item, index }) => <MenuRow row={item} selected={index === cursor} onPress={() => selectRow(index)} />}
          showsVerticalScrollIndicator={false}
          onLayout={(e) => {
            height.current = e.nativeEvent.layout.height;
            scrollToRow(cursor, false);
          }}
          style={{ flex: 1, marginHorizontal: PADDING }}
        />

        <Footer error={connected ? (marauder.error?.message ?? null) : null} note={menu.note} />
      </Animated.View>
    </View>
  );
}

function MenuRow({ row, selected, onPress }: { row: Row; selected: boolean; onPress: () => void }) {
  const color = selected ? "#000" : row.color;
  return (
    <Pressable
      onPress={onPress}
      style={{
        height: ROW_HEIGHT,
        paddingHorizontal: 10,
        borderRadius: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: selected ? row.color : undefined,
      }}>
      {row.icon && <SymbolView name={row.icon} size={15} weight="semibold" tintColor={color} />}
      <Text numberOfLines={1} style={{ color, fontSize: 13, fontWeight: selected ? "700" : "500", flex: 1 }}>
        {row.label}
      </Text>
      {!!row.detail && (
        <Text numberOfLines={1} style={{ color, fontSize: 10, flexShrink: 1, maxWidth: "60%", textAlign: "right" }}>
          {row.detail}
        </Text>
      )}
    </Pressable>
  );
}

const STATUS_COLOR: Record<MarauderStatus, string> = {
  disconnected: colors.rosa,
  connecting: colors.mostarda,
  searching: colors.mostarda,
  reconnecting: colors.mostarda,
  connected: colors.verde,
};

/** Modo à esquerda e temperatura à direita da Dynamic Island. */
function StatusBar({
  marauder: { status, mode, temperature },
  top,
}: {
  marauder: MarauderState;
  top: number;
}) {
  return (
    <View
      style={{
        position: "absolute",
        top,
        left: 36,
        right: 36,
        height: ISLAND_HEIGHT,
        flexDirection: "row",
        alignItems: "center",
      }}>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: STATUS_COLOR[status] }} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ color: colors.tinta3, fontSize: 10, flexShrink: 1 }}>
          {mode === null ? "" : modeName(mode)}
        </Text>
      </View>
      <View style={{ width: ISLAND_WIDTH }} />
      <Text numberOfLines={1} style={{ color: colors.tinta3, fontSize: 10, flex: 1, textAlign: "right" }}>
        {temperature === null ? "" : `${temperature.toFixed(1)} °C`}
      </Text>
    </View>
  );
}

const MOTION: Record<Motion["state"], { label: string; color: string }> = {
  CALIBRATING: { label: "Calibrando", color: colors.mostarda },
  "LOW DATA": { label: "Poucos dados", color: colors.tinta3 },
  STILL: { label: "Parado", color: colors.verde },
  POSSIBLE: { label: "Talvez", color: colors.mostarda },
  MOTION: { label: "Movimento", color: colors.laranja },
};

function MotionMeter({ motion }: { motion: Motion | null }) {
  const { label, color } = motion ? MOTION[motion.state] : { label: "Aguardando…", color: colors.tinta3 };
  return (
    <View style={{ marginHorizontal: PADDING + 10, marginVertical: 10, gap: 6 }}>
      <Text style={{ color, fontSize: 26, fontWeight: "700" }}>{label}</Text>
      <Text style={{ color: colors.tinta3, fontSize: 11 }}>
        {motion ? `movimento ${motion.motion} · confiança ${motion.reliability} · ${motion.rate}/s` : " "}
      </Text>
    </View>
  );
}

// Sem ouvir o alvo por mais que isso, o sinal mostrado já é velho.
const FOX_LOST_MS = 3000;

function FoxMeter({ fox, packets }: { fox: Fox | null; packets: boolean }) {
  const lost = !fox || fox.age > FOX_LOST_MS;
  const color = !fox || lost ? colors.tinta3 : fox.rssi >= -60 ? colors.verde : fox.rssi >= -75 ? colors.mostarda : colors.laranja;
  // −90 dBm = longe; −30 = encostado.
  const strength = !fox || lost ? 0 : Math.max(0, Math.min(1, (fox.rssi + 90) / 60));
  const headline = !fox ? "Aguardando…" : packets ? `${fox.packets} pacotes` : lost ? "Procurando…" : `${fox.rssi} dBm`;
  return (
    <View style={{ marginHorizontal: PADDING + 10, marginVertical: 10, gap: 8 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: packets && fox ? "#fff" : color, fontSize: 26, fontWeight: "700" }}>
        {headline}
      </Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: "#222", overflow: "hidden" }}>
        <View style={{ height: 8, borderRadius: 4, width: `${strength * 100}%`, backgroundColor: color }} />
      </View>
      <Text style={{ color: colors.tinta3, fontSize: 11 }}>
        {fox ? `canal ${fox.ch} · ouvido há ${(fox.age / 1000).toFixed(1)} s${packets ? ` · ${fox.rssi} dBm` : ""}` : " "}
      </Text>
    </View>
  );
}

const CHART_HEIGHT = 56;

/** Uma cor só: a altura é o valor, e os números ficam em texto. */
function Bars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <View style={{ height: CHART_HEIGHT, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
      {values.map((value, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: value ? Math.max(2, (value / max) * CHART_HEIGHT) : 1,
            borderTopLeftRadius: 2,
            borderTopRightRadius: 2,
            backgroundColor: value ? colors.ceu : "#333",
          }}
        />
      ))}
    </View>
  );
}

const SECONDS = 40;

function PacketMeter({ packets }: { packets: MarauderState["packets"] }) {
  const history = packets?.history ?? [];
  return (
    <View style={{ marginHorizontal: PADDING + 10, marginVertical: 10, gap: 8 }}>
      <Text style={{ color: packets ? "#fff" : colors.tinta3, fontSize: 26, fontWeight: "700" }}>
        {packets ? `${packets.last.mgmt + packets.last.data} pacotes/s` : "Aguardando…"}
      </Text>
      <Bars values={[...Array<number>(Math.max(0, SECONDS - history.length)).fill(0), ...history]} />
      <Text style={{ color: colors.tinta3, fontSize: 11 }}>{packets ? `canal ${packets.last.ch} · últimos ${SECONDS} s` : " "}</Text>
    </View>
  );
}

const CHANNEL_COUNT = 14;

function ChannelMeter({ channels }: { channels: number[] | null }) {
  const values = channels ?? Array<number>(CHANNEL_COUNT).fill(0);
  return (
    <View style={{ marginHorizontal: PADDING + 10, marginVertical: 10, gap: 4 }}>
      <Bars values={values} />
      <View style={{ flexDirection: "row", gap: 2 }}>
        {values.map((_, i) => (
          <Text key={i} numberOfLines={1} style={{ flex: 1, color: colors.tinta3, fontSize: 8, textAlign: "center" }}>
            {i + 1}
          </Text>
        ))}
      </View>
      <Text style={{ color: colors.tinta3, fontSize: 11 }}>
        {channels ? `pacotes por canal · mais cheio: ${Math.max(...channels)}` : "Aguardando…"}
      </Text>
    </View>
  );
}

/** Altura fixa: as linhas não pulam quando o aviso some. */
function Footer({ error, note }: { error: string | null; note: string | null }) {
  return (
    <View style={{ height: 46, paddingHorizontal: RADIUS, paddingTop: 6 }}>
      <Text numberOfLines={2} style={{ color: error ? colors.laranja : colors.tinta3, fontSize: 10, textAlign: "center" }}>
        {error ?? note ?? ""}
      </Text>
    </View>
  );
}
