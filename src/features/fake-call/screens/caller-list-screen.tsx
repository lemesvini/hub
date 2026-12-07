import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { importContact, setDefault, useFakeCall } from "../fake-call-store";
import type { FakeCaller } from "../types";

function openEditor(id: string) {
  router.push({ pathname: "/fake-call/[id]", params: { id } });
}

/** Contatos fake. A estrela marca o padrão (o que o timer usa). */
export function CallerListScreen() {
  const insets = useSafeAreaInsets();
  const { callers, defaultId } = useFakeCall();

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <FlatList
        data={callers}
        keyExtractor={(caller) => caller.id}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 16,
        }}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <ScreenHeader
            title="Contatos"
            right={
              <View style={{ flexDirection: "row", gap: 12 }}>
                <CircleButton
                  icon="person.crop.circle.badge.plus"
                  label="Importar do iPhone"
                  onPress={() => void importContact()}
                />
                <CircleButton icon="plus" label="Novo contato" onPress={() => openEditor("new")} />
              </View>
            }
          />
        }
        ListEmptyComponent={
          <Text style={{ color: colors.tinta2, fontSize: 14, marginTop: 24, textAlign: "center" }}>
            Nenhum contato ainda.
          </Text>
        }
        renderItem={({ item }) => <CallerRow caller={item} isDefault={item.id === defaultId} />}
      />
    </View>
  );
}

function CallerRow({ caller, isDefault }: { caller: FakeCaller; isDefault: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Pressable
        onPress={() => openEditor(caller.id)}
        style={({ pressed }) => ({ flex: 1, paddingVertical: 18, gap: 6, opacity: pressed ? 0.5 : 1 })}>
        <Text style={{ color: colors.tinta, fontSize: 14, fontWeight: "600" }}>{caller.name}</Text>
        {!!(caller.phone || caller.video) && (
          <Text style={{ color: colors.tinta2, fontSize: 12 }}>
            {[caller.phone, caller.video ? "vídeo" : null].filter(Boolean).join(" · ")}
          </Text>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isDefault ? `${caller.name} é o padrão` : `Tornar ${caller.name} o padrão`}
        onPress={() => setDefault(caller.id)}
        hitSlop={12}>
        <SymbolView
          name={isDefault ? "star.fill" : "star"}
          size={20}
          tintColor={isDefault ? colors.laranja : colors.tinta3}
        />
      </Pressable>
    </View>
  );
}

function Separator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
