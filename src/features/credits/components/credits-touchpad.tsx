import { Touchpad } from "@/components/touchpad";
import { type StyleProp, type ViewStyle } from "react-native";
import { closeCredits } from "../credits-store";

// Buy Me a Coffee desligado por enquanto (a página ainda não aceita apoios).
// Pra religar: descomente os imports, o `↓` no onSwipe e a dica dentro do Touchpad.
// import { Text } from "@/components/text";
// import { colors } from "@/theme/colors";
// import { openBrowserAsync } from "expo-web-browser";
// import { SymbolView } from "expo-symbols";
// import { View } from "react-native";
// const COFFEE_URL = "https://buymeacoffee.com/lemesvini";

/** Touchpad dos créditos: toque ou ↑ fecha. */
export function CreditsTouchpad({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Touchpad
      style={style}
      onTap={closeCredits}
      onSwipe={(direction) => {
        if (direction === "up") closeCredits();
        // if (direction === "down") void openBrowserAsync(COFFEE_URL);
      }}>
      {/* Dica só visual (não captura toque): o pad inteiro segue respondendo aos gestos.
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: 28,
          left: 0,
          right: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}>
        <SymbolView name="cup.and.saucer.fill" size={13} tintColor={colors.tinta2} />
        <Text style={{ color: colors.tinta2, fontSize: 11, fontWeight: "500" }}>buy me a coffee</Text>
        <SymbolView name="arrow.down" size={11} weight="semibold" tintColor={colors.tinta2} />
      </View>
      */}
    </Touchpad>
  );
}
