import { ActionDeck, useActionDeck } from "@/components/action-deck";
import { items } from "@/components/items";
import { Touchpad } from "@/components/touchpad";
import { colors } from "@/theme/colors";
import { View } from "react-native";

const canvasMargin = 4;

export default function Index() {
  const deck = useActionDeck(items);

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <ActionDeck
        deck={deck}
        style={{
          height: "60%",
          marginTop: canvasMargin,
          marginHorizontal: canvasMargin,
        }}
      />
      <Touchpad
        onSwipe={deck.onSwipe}
        onTap={deck.onTap}
        onFastScroll={deck.onFastScroll}
        style={{
          height: "39%",
          borderRadius: 50,
          marginBottom: canvasMargin,
          marginHorizontal: canvasMargin,
        }}
      />
    </View>
  );
}
