import { Touchpad, type SwipeDirection } from "@/components/touchpad";
import { colors } from "@/theme/colors";
import { useState } from "react";
import { Text, View } from "react-native";

// Itens provisórios, só pra testar a navegação.
const items = ["Item 1", "Item 2", "Item 3", "Item 4"];

export default function Index() {
  const canvasMargin = 4;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  function handleSwipe(direction: SwipeDirection) {
    if (direction === "left") setIndex((i) => Math.min(i + 1, items.length - 1));
    if (direction === "right") setIndex((i) => Math.max(i - 1, 0));
    if (direction === "up") setSelected(null); // ex.: voltar / fechar
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.papel,
      }}>
      <View
        style={{
          backgroundColor: '#000',
          height: "60%",
          // width: "100%",
          borderRadius: 50,
          marginTop: canvasMargin,
          marginRight: canvasMargin,
          marginLeft: canvasMargin,
          alignItems: "center",
          justifyContent: "center",
        }}>
          <Text style={{ color: "#fff", fontSize: 32 }}>{items[index]}</Text>
          {selected && (
            <Text style={{ color: "#fff", opacity: 0.6, marginTop: 8 }}>
              Selecionado: {selected}
            </Text>
          )}
      </View>
      <Touchpad
        onSwipe={handleSwipe}
        onTap={() => setSelected(items[index])}
        style={{
          // backgroundColor: colors.laranja,
          height: "39%",
          borderRadius: 50,
          marginBottom: canvasMargin,
          marginRight: canvasMargin,
          marginLeft: canvasMargin,
        }}
      />
    </View>
  );
}
