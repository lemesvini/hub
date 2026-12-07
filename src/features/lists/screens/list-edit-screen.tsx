import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { colors } from "@/theme/colors";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chips, Field, Input, TextButton } from "../components/form";
import { deleteList, getList, newId, saveList } from "../lists-store";
import type { FieldType, ListField } from "../types";

const TYPES: { value: FieldType; label: string }[] = [
  { value: "string", label: "Texto" },
  { value: "int", label: "Número" },
];

/** Cria (`id` = "new") ou edita uma lista: nome, parâmetros e atalho no deck. */
export function ListEditScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const existing = id === "new" ? undefined : getList(id);
  const [listId] = useState(() => existing?.id ?? newId());
  const [name, setName] = useState(existing?.name ?? "");
  const [fields, setFields] = useState<ListField[]>(
    () => existing?.fields ?? [],
  );

  function updateField(fieldId: string, patch: Partial<ListField>) {
    setFields((all) => all.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)));
  }

  function removeField(field: ListField) {
    const used = existing?.items.some((i) => i.values[field.id] != null);
    const drop = () => setFields((all) => all.filter((f) => f.id !== field.id));
    if (!used) return drop();
    Alert.alert(`Remover ${field.name || "parâmetro"}?`, "Os valores dele nos itens somem ao salvar.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Remover", style: "destructive", onPress: drop },
    ]);
  }

  function save() {
    const trimmed = name.trim();
    if (!trimmed) return Alert.alert("Falta o nome", "É o nome que aparece no deck e na listagem.");
    const cleaned = fields.map((f) => ({ ...f, name: f.name.trim() }));
    if (cleaned.some((f) => !f.name)) return Alert.alert("Parâmetro sem nome", "Dê um nome a cada parâmetro.");
    saveList({ id: listId, name: trimmed, icon: existing?.icon ?? "list.bullet", fields: cleaned });
    router.back();
  }

  function remove() {
    Alert.alert(`Apagar ${existing?.name}?`, "Todos os itens dela somem junto.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => {
          deleteList(listId);
          router.dismissTo("/lists");
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 24 }}>
      <ScreenHeader
        title={existing ? "Editar lista" : "Nova lista"}
        right={<CircleButton icon="checkmark" label="Salvar" color={colors.laranja} onPress={save} />}
      />

      <Field label="Nome">
        <Input value={name} onChangeText={setName} placeholder="Mercado" autoFocus={!existing} />
      </Field>

      <Field label="Parâmetros">
        {fields.map((field) => (
          <View key={field.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Input
                value={field.name}
                onChangeText={(v) => updateField(field.id, { name: v })}
                placeholder="Nome do parâmetro"
                style={{ flex: 1 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remover ${field.name || "parâmetro"}`}
                onPress={() => removeField(field)}
                hitSlop={8}>
                <SymbolView name="minus.circle.fill" size={22} tintColor={colors.laranja} />
              </Pressable>
            </View>
            <Chips options={TYPES} value={field.type} onChange={(type) => updateField(field.id, { type })} />
          </View>
        ))}
        <TextButton
          label="+ Adicionar parâmetro"
          onPress={() => setFields((all) => [...all, { id: newId(), name: "", type: "string" }])}
        />
      </Field>

      {existing && <TextButton label="Apagar lista" color={colors.laranja} onPress={remove} />}
    </ScrollView>
  );
}
