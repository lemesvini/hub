import { Unbounded_300Light } from "@expo-google-fonts/unbounded/300Light";
import { Unbounded_400Regular } from "@expo-google-fonts/unbounded/400Regular";
import { Unbounded_500Medium } from "@expo-google-fonts/unbounded/500Medium";
import { Unbounded_600SemiBold } from "@expo-google-fonts/unbounded/600SemiBold";
import { Unbounded_700Bold } from "@expo-google-fonts/unbounded/700Bold";

// Cada peso é registrado com um nome próprio. O <Text> de
// components/text.tsx troca o `fontWeight` pelo nome certo; assim não
// dependemos do iOS escolher o peso dentro de uma família customizada.
export const fontFaces = {
  Unbounded_300Light,
  Unbounded_400Regular,
  Unbounded_500Medium,
  Unbounded_600SemiBold,
  Unbounded_700Bold,
};

export const fontByWeight = {
  "300": "Unbounded_300Light",
  "400": "Unbounded_400Regular",
  "500": "Unbounded_500Medium",
  "600": "Unbounded_600SemiBold",
  "700": "Unbounded_700Bold",
} as const;

export type FontWeight = keyof typeof fontByWeight;
