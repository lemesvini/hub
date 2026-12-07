import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

/** Voltar + título grande. `right` vai no canto direito (ex.: apagar). */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ gap: 20, marginBottom: 20 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <CircleButton icon="chevron.left" label="Voltar" onPress={() => router.back()} />
        {right}
      </View>
      <Text style={{ color: colors.tinta, fontSize: 32, fontWeight: "700" }}>{title}</Text>
    </View>
  );
}

export function CircleButton({
  icon,
  label,
  onPress,
  color = colors.tinta,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}>
      <SymbolView name={icon} size={18} weight="semibold" tintColor={colors.papel} />
    </Pressable>
  );
}
