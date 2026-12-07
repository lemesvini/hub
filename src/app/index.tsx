import { ActionDeck, useActionDeck } from "@/components/action-deck";
import { useDeckItems } from "@/components/items";
import { Touchpad } from "@/components/touchpad";
import { CreditsPanel, CreditsTouchpad, useCredits } from "@/features/credits";
import { TimerPanel, TimerTouchpad, useFakeCall } from "@/features/fake-call";
import { MinigamesView, useMinigames } from "@/features/minigames";
import { RadioPanel, RadioTouchpad, stopRadio, useRadio } from "@/features/radio";
import { RecorderPanel, RecorderTouchpad, useRecorder } from "@/features/voice-memos";
import { colors } from "@/theme/colors";
import { useEffect } from "react";
import { View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const canvasMargin = 4;

const deckStyle: ViewStyle = {
  height: "60%",
  marginTop: canvasMargin,
  marginHorizontal: canvasMargin,
};

// No iPhone 15 a Dynamic Island termina 11pt acima do fim da safe area.
const ISLAND_TO_INSET = 11;
// Respiro entre a ilha e o título do deck.
const TITLE_GAP = 4;

const touchpadStyle: ViewStyle = {
  height: "39%",
  borderRadius: 50,
  marginBottom: canvasMargin,
  marginHorizontal: canvasMargin,
};

export default function Index() {
  const deck = useActionDeck(useDeckItems());
  // Título logo abaixo da Dynamic Island, em coordenadas do deck.
  const titleTop = useSafeAreaInsets().top - ISLAND_TO_INSET + TITLE_GAP - canvasMargin;
  // Gravando (ou mostrando a confirmação), o painel e o touchpad da gravação
  // tomam o lugar do deck e do touchpad normal.
  const recording = useRecorder().status !== "idle";
  // Com o rádio aberto, o painel do dial toma o lugar do deck e o touchpad
  // vira sintonia.
  const radioOpen = useRadio().open;
  // Escolhendo os minutos da chamada falsa, o seletor toma o lugar do deck.
  const timerOpen = useFakeCall().pickerOpen;
  // Minigames: o deck cresce e vira tela de jogo, o touchpad vira controle.
  const minigamesOpen = useMinigames().open;
  // Créditos passando no lugar do deck; o touchpad fecha (toque/↑) ou abre o café (↓).
  const creditsOpen = useCredits().open;

  // O gravador assume a sessão de áudio: o rádio desliga antes.
  useEffect(() => {
    if (recording) stopRadio();
  }, [recording]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      {recording ? (
        <>
          <RecorderPanel style={deckStyle} />
          <RecorderTouchpad style={touchpadStyle} />
        </>
      ) : radioOpen ? (
        <>
          <RadioPanel style={deckStyle} titleTop={titleTop} />
          <RadioTouchpad style={touchpadStyle} />
        </>
      ) : creditsOpen ? (
        <>
          <CreditsPanel style={deckStyle} />
          <CreditsTouchpad style={touchpadStyle} />
        </>
      ) : minigamesOpen ? (
        <MinigamesView titleTop={titleTop} />
      ) : timerOpen ? (
        <>
          <TimerPanel style={deckStyle} titleTop={titleTop} />
          <TimerTouchpad style={touchpadStyle} />
        </>
      ) : (
        <>
          <ActionDeck deck={deck} style={deckStyle} titleTop={titleTop} />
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
