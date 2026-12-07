import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openList } from "../deck-item";
import { pendingCount } from "../format";
import { setShortcut, useLists } from "../lists-store";
import type { UserList } from "../types";

/** Ajustes: todas as listas, criar lista e a estrela do atalho (botão ← do deck). */
export function ListsScreen() {
  const insets = useSafeAreaInsets();
  const { lists, shortcutId } = useLists();

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <FlatList
        data={lists}
        keyExtractor={(list) => list.id}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <ScreenHeader
            title="Listas"
            right={
              <CircleButton
                icon="plus"
                label="Nova lista"
                onPress={() => router.push({ pathname: "/lists/edit/[id]", params: { id: "new" } })}
              />
            }
          />
        }
        ListEmptyComponent={
          <Text style={{ color: colors.tinta2, fontSize: 14, marginTop: 24, textAlign: "center" }}>Nenhuma lista ainda.</Text>
        }
        renderItem={({ item }) => <ListRow list={item} isShortcut={item.id === shortcutId} />}
      />
    </View>
  );
}

function ListRow({ list, isShortcut }: { list: UserList; isShortcut: boolean }) {
  const pending = pendingCount(list);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable
        onPress={() => openList(list.id)}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 18, opacity: pressed ? 0.5 : 1 })}>
        <SymbolView name={list.icon} size={20} tintColor={colors.tinta} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: colors.tinta, fontSize: 14, fontWeight: "600" }}>{list.name}</Text>
          <Text style={{ color: colors.tinta2, fontSize: 12 }}>{pending === 1 ? "1 pendente" : `${pending} pendentes`}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isShortcut ? `${list.name} está no atalho` : `Pôr ${list.name} no atalho`}
        onPress={() => setShortcut(list.id)}
        hitSlop={12}>
        <SymbolView name={isShortcut ? "star.fill" : "star"} size={20} tintColor={isShortcut ? colors.laranja : colors.tinta3} />
      </Pressable>
    </View>
  );
}

function Separator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
