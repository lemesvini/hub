import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router, type Href } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { FlatList, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Activity, ActivityStatus } from "../activity-storage";
import { undoActivity, undoableIntents, useHubby } from "../hubby-store";

const ICONS: Record<ActivityStatus, { name: SFSymbol; color: string }> = {
  feito: { name: "checkmark.circle.fill", color: colors.verde },
  desfeito: { name: "arrow.uturn.backward.circle", color: colors.tinta3 },
  erro: { name: "exclamationmark.circle.fill", color: colors.laranja },
};

/** Atividades recentes, sem borda, no mesmo modelo das listagens da lists. */
export function ActivityList({ style }: { style?: StyleProp<ViewStyle> }) {
  const { activities } = useHubby();
  const undoable = undoableIntents();

  return (
    <FlatList
      style={style}
      data={activities}
      keyExtractor={(a) => a.id}
      ItemSeparatorComponent={Separator}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={
        <Text style={{ color: colors.tinta2, fontSize: 12, paddingVertical: 18 }}>Suas atividades aparecem aqui.</Text>
      }
      renderItem={({ item }) => (
        <ActivityRow activity={item} canUndo={item.status === "feito" && item.desfazer != null && undoable.has(item.intent)} />
      )}
    />
  );
}

function ActivityRow({ activity, canUndo }: { activity: Activity; canUndo: boolean }) {
  const icon = ICONS[activity.status];
  const undone = activity.status === "desfeito";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <SymbolView name={icon.name} size={22} tintColor={icon.color} />
      <Pressable
        disabled={!activity.link}
        onPress={() => activity.link && router.push(activity.link as Href)}
        style={({ pressed }) => ({ flex: 1, paddingVertical: 14, gap: 4, opacity: pressed ? 0.5 : undone ? 0.45 : 1 })}>
        <Text
          numberOfLines={1}
          style={{ color: colors.tinta, fontSize: 14, fontWeight: "600", textDecorationLine: undone ? "line-through" : "none" }}>
          {activity.resumo}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.tinta2, fontSize: 12 }}>
          {formatTime(activity.at)} · {activity.texto}
        </Text>
      </Pressable>
      {canUndo && (
        <Pressable onPress={() => void undoActivity(activity.id)} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
          <Text style={{ color: colors.tinta, fontSize: 12, fontWeight: "600" }}>Desfazer</Text>
        </Pressable>
      )}
    </View>
  );
}

/** "14:05" hoje; "7/12 14:05" em outro dia. */
function formatTime(at: number) {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? time : `${d.getDate()}/${d.getMonth() + 1} ${time}`;
}

function Separator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
