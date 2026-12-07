import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Switch, TextInput, View, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deleteCaller, getCaller, newCallerId, previewCall, saveCaller, useFakeCall } from "../fake-call-store";
import type { FakeCaller } from "../types";

/** Cria (`id` = "new") ou edita um contato fake. */
export function CallerEditScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const { defaultId } = useFakeCall();
  const existing = id === "new" ? undefined : getCaller(id);
  const [callerId] = useState(() => existing?.id ?? newCallerId());
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [video, setVideo] = useState(existing?.video ?? false);
  const [isDefault, setIsDefault] = useState(existing ? existing.id === defaultId : false);

  function build(): FakeCaller | null {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert("Falta o nome", "É o nome que aparece grande na tela de chamada.");
      return null;
    }
    return { ...existing, id: callerId, name: trimmed, phone: phone.trim() || undefined, video };
  }

  function save() {
    const caller = build();
    if (!caller) return;
    saveCaller(caller, isDefault);
    router.back();
  }

  function test() {
    const caller = build();
    if (caller) previewCall(caller);
  }

  function remove() {
    Alert.alert(`Apagar ${existing?.name}?`, undefined, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => {
          deleteCaller(callerId);
          router.back();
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
        title={existing ? "Editar" : "Novo contato"}
        right={<CircleButton icon="checkmark" label="Salvar" color={colors.laranja} onPress={save} />}
      />

      <Field label="Nome" hint="O nome grande na tela de chamada.">
        <Input value={name} onChangeText={setName} placeholder="Mãe" autoFocus={!existing} />
      </Field>

      <Field
        label="Telefone"
        hint="Opcional. Se bater com alguém da sua Agenda, o iPhone mostra o nome e a foto desse contato.">
        <Input value={phone} onChangeText={setPhone} placeholder="+55 11 99999-9999" keyboardType="phone-pad" />
      </Field>

      <Toggle label="Chamada de vídeo" value={video} onValueChange={setVideo} />
      <Toggle label="Contato padrão" value={isDefault} onValueChange={setIsDefault} disabled={existing?.id === defaultId} />

      <View style={{ gap: 12 }}>
        <TextButton label="Testar chamada agora" onPress={test} />
        {existing && <TextButton label="Apagar contato" color={colors.laranja} onPress={remove} />}
      </View>
    </ScrollView>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      {children}
      {!!hint && <Text style={{ color: colors.tinta2, fontSize: 11, lineHeight: 16 }}>{hint}</Text>}
    </View>
  );
}

function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.tinta3}
      {...props}
      style={{
        fontFamily: fontByWeight["400"],
        fontSize: 15,
        color: colors.tinta,
        backgroundColor: "#fff",
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
      }}
    />
  );
}

function Toggle({
  label,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} disabled={disabled} trackColor={{ true: colors.laranja }} />
    </View>
  );
}

function TextButton({ label, onPress, color = colors.tinta }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.5 : 1 })}>
      <Text style={{ color, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
