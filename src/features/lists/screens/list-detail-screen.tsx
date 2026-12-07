import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TextButton } from "../components/form";
import { openItemEditor } from "../deck-item";
import { describeItem } from "../format";
import { clearDone, toggleItem, useLists } from "../lists-store";
import type { ListItem, UserList } from "../types";

/** Itens de uma lista. O círculo marca como feito; feitos descem pro fim. */
export function ListDetailScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const { lists } = useLists();
  const list = lists.find((l) => l.id === id);

  if (!list) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.papel, paddingTop: insets.top + 12, paddingHorizontal: 16 }}>
        <ScreenHeader title="Lista apagada" />
      </View>
    );
  }

  const items = [...list.items.filter((i) => !i.done), ...list.items.filter((i) => i.done)];
  const hasDone = items.length > 0 && items[items.length - 1].done;

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <ScreenHeader
            title={list.name}
            right={
              <View style={{ flexDirection: "row", gap: 12 }}>
                <CircleButton
                  icon="slider.horizontal.3"
                  label="Editar lista"
                  onPress={() => router.push({ pathname: "/lists/edit/[id]", params: { id: list.id } })}
                />
                <CircleButton icon="plus" label="Novo item" onPress={() => openItemEditor(list.id)} />
              </View>
            }
          />
        }
        ListEmptyComponent={
          <Text style={{ color: colors.tinta2, fontSize: 14, marginTop: 24, textAlign: "center" }}>Lista vazia.</Text>
        }
        ListFooterComponent={
          hasDone ? (
            <View style={{ marginTop: 16 }}>
              <TextButton label="Limpar feitos" color={colors.laranja} onPress={() => clearDone(list.id)} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <ItemRow list={list} item={item} />}
      />
    </View>
  );
}

function ItemRow({ list, item }: { list: UserList; item: ListItem }) {
  const { title, detail } = describeItem(list, item);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done }}
        accessibilityLabel={title}
        onPress={() => toggleItem(list.id, item.id)}
        hitSlop={12}>
        <SymbolView
          name={item.done ? "checkmark.circle.fill" : "circle"}
          size={22}
          tintColor={item.done ? colors.verde : colors.tinta3}
        />
      </Pressable>
      <Pressable
        onPress={() => openItemEditor(list.id, item.id)}
        style={({ pressed }) => ({ flex: 1, paddingVertical: 18, gap: 6, opacity: pressed ? 0.5 : item.done ? 0.45 : 1 })}>
        <Text
          style={{
            color: colors.tinta,
            fontSize: 14,
            fontWeight: "600",
            textDecorationLine: item.done ? "line-through" : "none",
          }}>
          {title}
        </Text>
        {!!detail && <Text style={{ color: colors.tinta2, fontSize: 12 }}>{detail}</Text>}
      </Pressable>
    </View>
  );
}

function Separator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
