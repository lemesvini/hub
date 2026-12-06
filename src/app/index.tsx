import { ActionDeck, useActionDeck } from "@/components/action-deck";
import { useDeckItems } from "@/components/items";
import { Touchpad } from "@/components/touchpad";
import { RecorderPanel, RecorderTouchpad, useRecorder } from "@/features/voice-memos";
import { colors } from "@/theme/colors";
import { View, type ViewStyle } from "react-native";

const canvasMargin = 4;

const deckStyle: ViewStyle = {
  height: "60%",
  marginTop: canvasMargin,
  marginHorizontal: canvasMargin,
};

const touchpadStyle: ViewStyle = {
  height: "39%",
  borderRadius: 50,
  marginBottom: canvasMargin,
  marginHorizontal: canvasMargin,
};

export default function Index() {
  const deck = useActionDeck(useDeckItems());
  // Gravando (ou mostrando a confirmação), o painel e o touchpad da gravação
  // tomam o lugar do deck e do touchpad normal.
  const recording = useRecorder().status !== "idle";

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      {recording ? (
        <>
          <RecorderPanel style={deckStyle} />
          <RecorderTouchpad style={touchpadStyle} />
        </>
      ) : (
        <>
          <ActionDeck deck={deck} style={deckStyle} />
          <Touchpad
            onSwipe={deck.onSwipe}
            onTap={deck.onTap}
            onFastScroll={deck.onFastScroll}
            style={touchpadStyle}
          />
        </>
      )}
    </View>
  );
}
