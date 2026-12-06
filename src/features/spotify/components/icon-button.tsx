import { SymbolView, type SFSymbol } from "expo-symbols";
import { Pressable } from "react-native";

type Props = {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  /** Tamanho do símbolo. A área de toque é sempre um pouco maior. */
  size?: number;
  color?: string;
  disabled?: boolean;
};

/** Só o símbolo, sem fundo, como os controles do StandBy. */
export function IconButton({ icon, label, onPress, size = 34, color = "#fff", disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={Math.max(12, size / 2)}
      style={({ pressed }) => ({
        opacity: disabled ? 0.3 : pressed ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}>
      <SymbolView name={icon} size={size} weight="semibold" tintColor={color} />
    </Pressable>
  );
}
