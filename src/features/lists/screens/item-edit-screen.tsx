import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chips, Field, Input, TextButton } from "../components/form";
import { describeItem } from "../format";
import { deleteItem, getList, newId, saveItem, useLists } from "../lists-store";
import { ITEM_TITLE_MAX, type ListItem } from "../types";

/**
 * Cria (`itemId` = "new") ou edita um item. O título grande do topo é o
 * título do registro, editável no lugar. Ao criar, dá pra trocar de lista.
 */
export function ItemEditScreen({ listId, itemId }: { listId: string; itemId: string }) {
  const insets = useSafeAreaInsets();
  const { lists } = useLists();
  const [currentListId, setCurrentListId] = useState(listId);
  const list = getList(currentListId) ?? lists[0];
  const existing = itemId === "new" ? undefined : list?.items.find((i) => i.id === itemId);
  const [id] = useState(() => existing?.id ?? newId());
  // Item antigo sem título: começa com o que aparecia como título na lista.
  const [title, setTitle] = useState(() =>
    existing && list ? describeItem(list, existing).title.slice(0, ITEM_TITLE_MAX) : "",
  );
  // Tudo como texto enquanto edita; vira número só ao salvar.
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(existing?.values ?? {}).map(([k, v]) => [k, String(v)])),
  );

  if (!list) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.papel, paddingTop: insets.top + 12, paddingHorizontal: 16 }}>
        <ScreenHeader title="Nenhuma lista" />
      </View>
    );
  }

  function save() {
    if (!list) return;
    const trimmed = title.trim();
    if (!trimmed) return Alert.alert("Falta o título", "Escreva o título no lugar de “Novo item”.");
    const out: ListItem["values"] = {};
    for (const field of list.fields) {
      const raw = values[field.id]?.trim();
      if (!raw) continue;
      out[field.id] = field.type === "int" ? parseInt(raw, 10) : raw;
    }
    // Mantém o resto do item (ex.: lembrete).
    saveItem(list.id, { ...existing, id, title: trimmed, values: out, done: existing?.done ?? false });
    router.back();
  }

  function remove() {
    if (!list) return;
    deleteItem(list.id, id);
    router.back();
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 24 }}>
      <View style={{ gap: 20 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <CircleButton icon="chevron.left" label="Voltar" onPress={() => router.back()} />
          <CircleButton icon="checkmark" label="Salvar" color={colors.laranja} onPress={save} />
        </View>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Novo item"
          placeholderTextColor={colors.tinta3}
          maxLength={ITEM_TITLE_MAX}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          autoFocus={!existing}
          accessibilityLabel="Título"
          style={{ fontFamily: fontByWeight["700"], fontSize: 32, color: colors.tinta, padding: 0 }}
        />
      </View>

      {!existing && lists.length > 1 && (
        <Field label="Lista">
          <Chips
            options={lists.map((l) => ({ value: l.id, label: l.name }))}
            value={list.id}
            onChange={setCurrentListId}
          />
        </Field>
      )}

      {list.fields.map((field, index) => (
        <Field key={field.id} label={field.name}>
          <Input
            value={values[field.id] ?? ""}
            onChangeText={(v) =>
              setValues((all) => ({ ...all, [field.id]: field.type === "int" ? v.replace(/[^0-9]/g, "") : v }))
            }
            keyboardType={field.type === "int" ? "number-pad" : "default"}
            returnKeyType={index === list.fields.length - 1 ? "done" : "next"}
          />
        </Field>
      ))}

      {existing && <TextButton label="Apagar item" color={colors.laranja} onPress={remove} />}
    </ScrollView>
  );
}
