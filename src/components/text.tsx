import { fontByWeight, type FontWeight } from "@/theme/fonts";
import { Text as RNText, StyleSheet, type TextProps } from "react-native";

/**
 * Text do app: sempre Unbounded. Use no lugar do Text do react-native.
 * `fontWeight` no style é convertido para o arquivo daquele peso.
 */
export function Text({ style, ...props }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const weight = normalizeWeight(flat.fontWeight);

  return (
    <RNText
      {...props}
      style={[style, { fontFamily: fontByWeight[weight], fontWeight: undefined }]}
    />
  );
}

function normalizeWeight(weight: unknown): FontWeight {
  if (weight === "bold") return "700";
  if (weight === "normal" || weight == null) return "400";
  const n = Number(weight);
  if (Number.isNaN(n)) return "400";
  if (n <= 300) return "300";
  if (n >= 700) return "700";
  return String(Math.round(n / 100) * 100) as FontWeight;
}
