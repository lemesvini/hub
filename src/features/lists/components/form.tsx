import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import type { ReactNode } from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      {children}
      {!!hint && <Text style={{ color: colors.tinta2, fontSize: 11, lineHeight: 16 }}>{hint}</Text>}
    </View>
  );
}

export function Input({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.tinta3}
      {...props}
      style={[
        {
          fontFamily: fontByWeight["400"],
          fontSize: 15,
          color: colors.tinta,
          backgroundColor: "#fff",
          borderRadius: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
        },
        style,
      ]}
    />
  );
}

export function TextButton({ label, onPress, color = colors.tinta }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.5 : 1 })}>
      <Text style={{ color, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/** Escolha única entre poucas opções, em pílulas. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => ({
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: selected ? colors.tinta : "#fff",
              opacity: pressed ? 0.6 : 1,
            })}>
            <Text style={{ color: selected ? colors.papel : colors.tinta, fontSize: 12, fontWeight: "600" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
