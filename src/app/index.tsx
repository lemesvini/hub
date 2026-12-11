import { ActionDeck, useActionDeck } from "@/components/action-deck";
import { useDeckItems } from "@/components/items";
import { Touchpad } from "@/components/touchpad";
import { CreditsPanel, CreditsTouchpad, useCredits } from "@/features/credits";
import { TimerPanel, TimerTouchpad, useFakeCall } from "@/features/fake-call";
import {
  HubbyPowerButton,
  HubbyTouchpad,
  HubbyView,
  OnboardingTouchpad,
  showDeckNotice,
  startOnboarding,
  useHubby,
  useOnboarding,
} from "@/features/hubby";
import {
  connectOnLaunch,
  MarauderPanel,
  MarauderTouchpad,
  openMarauder,
  useMarauderMenu,
} from "@/features/marauder";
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
  // Placa ESP32 aberta: o menu do Marauder toma o lugar do deck.
  const marauderOpen = useMarauderMenu().open;
  // Créditos passando no lugar do deck; o touchpad fecha (toque/↑) ou abre o café (↓).
  const creditsOpen = useCredits().open;
  // Hubby aberto: o deck encolhe no painel do topo e o touchpad só fecha (↑).
  const { open: hubbyOpen, closing: hubbyClosing } = useHubby();
  // Aberto a partir do item do Hubby, os olhos do deck viram o rosto do painel.
  // De outro item (botão power), o rosto só aparece; ao fechar, o item daquele
  // lugar desce de volta (landing) em vez de surgir de repente.
  const onHubbyItem = deck.item?.key === "hubby";
  // Botão power do Hubby: sempre na home, como um botão físico; some quando
  // outro painel toma o lugar do deck (Proposta 1).
  const showPower = !recording && !radioOpen && !creditsOpen && !minigamesOpen && !timerOpen && !marauderOpen;
  // Primeira abertura: o Hubby se apresenta no item dele com tudo bloqueado.
  const onboarding = useOnboarding() !== null;

  useEffect(() => {
    void startOnboarding();
  }, []);

  // Placa ESP32 por perto ao abrir o app: o Hubby avisa na caixa de texto.
  useEffect(() => {
    void connectOnLaunch().then((found) => {
      if (!found) return;
      showDeckNotice({
        image: require("../../assets/esp32-girando.gif"),
        title: "ESP32-S3",
        text: "Dispositivo encontrado",
        onPress: openMarauder,
      });
    });
  }, []);

  useEffect(() => {
    if (hubbyClosing && !onHubbyItem) deck.land();
    // Só no começo do fechar; `deck.land` muda a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubbyClosing, onHubbyItem]);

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
      ) : hubbyOpen ? (
        <>
          <HubbyView style={deckStyle} titleTop={titleTop} fromDeckItem={onHubbyItem} />
          <HubbyTouchpad style={touchpadStyle} />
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
      ) : marauderOpen ? (
        <>
          <MarauderPanel style={deckStyle} titleTop={titleTop} />
          <MarauderTouchpad style={touchpadStyle} />
        </>
      ) : timerOpen ? (
        <>
          <TimerPanel style={deckStyle} titleTop={titleTop} />
          <TimerTouchpad style={touchpadStyle} />
        </>
      ) : (
        <>
          <ActionDeck deck={deck} style={deckStyle} titleTop={titleTop} />
          {onboarding ? (
            <OnboardingTouchpad style={touchpadStyle} />
          ) : (
            <Touchpad
              onSwipe={deck.onSwipe}
              onTap={deck.onTap}
              onFastScroll={deck.onFastScroll}
              style={touchpadStyle}
            />
          )}
        </>
      )}
      {showPower && (
        <View
          pointerEvents={onboarding ? "none" : "box-none"}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <HubbyPowerButton />
        </View>
      )}
    </View>
  );
}
