import { PUNCH_SPRING } from "@/components/action-deck";
import { colors } from "@/theme/colors";
import { SymbolView } from "expo-symbols";
import { useWindowDimensions, View } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  useLongPressGesture,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { selectHaptic } from "../../../../modules/touch-haptics";
import {
  cancelPower,
  holdPower,
  isHoldListening,
  pressPower,
  releasePower,
  useHubby,
} from "../hubby-store";
import {
  openProgress,
  powerCancel,
  powerCenterY,
  powerGrow,
  powerPress,
} from "../layout";

/** Botão power e onda: laranja, a cor de destaque do app. */
export const POWER_COLOR = colors.laranja;
/** Resto do Hubby (olhos ouvindo, resposta de sucesso, botão de baixar). */
export const HUBBY_COLOR = colors.lavanda;

// Aba na borda direita, como o botão lateral do iPhone. Parte dela fica além
// da borda (OFFSCREEN): só o lado de dentro aparece, arredondado.
const REST = { width: 10, height: 96 };
/** Ouvindo: maior, sem sair do lugar. */
const GROWN = { width: 18, height: 124 };
/** Com o Hubby aberto: maior, com o ícone de microfone. */
const OPEN = { width: 26, height: 108 };
const OPEN_GROWN = { width: 32, height: 124 };
/** Cantos: 10 na home, mais redondos com o Hubby aberto. */
const RADIUS = 10;
const OPEN_RADIUS = 18;
/** A mais na largura enquanto o dedo aperta. */
const PRESS_EXTRA = 10;
const OFFSCREEN = 16;
// Borda cor de papel em volta da aba (como na imagem do Vini): parece
// recortada do deck. Mesma espessura da margem entre o deck e a tela.
const BORDER = 4;

// Área de toque maior que a aba. Na home fica sobre a borda do deck, que
// não recebe toques (o deck é controlado pelo touchpad). Com o Hubby aberto
// acompanha a aba maior; as atividades começam abaixo dela.
const TOUCH = { width: 52, height: 170 };
const TOUCH_OPEN_WIDTH = OPEN_GROWN.width + BORDER + 8;
/** Distância da lista de atividades até a borda direita da tela. */
export const ACTIVITY_RIGHT = 40;
/** Largura da aba crescida com o Hubby aberto: até onde a onda vai. */
export const POWER_GROWN_WIDTH = OPEN_GROWN.width + BORDER + 6;

/** Segurar mais que isso = falar enquanto aperta. Menos = toque (abre e ouve). */
const HOLD_MS = 280;

const press = () => {
  powerPress.value = withSpring(1, PUNCH_SPRING);
};
const unpress = () => {
  powerPress.value = withTiming(0, { duration: 180 });
};

/** Arrastar pra esquerda (pro meio da tela) segurando: soltar daí cancela. */
const CANCEL_DX = 80;
// Lido ao soltar; o pan só atualiza, quem decide é o long press.
let cancelArmed = false;
function setCancelArmed(armed: boolean, haptic = true) {
  if (armed === cancelArmed) return;
  cancelArmed = armed;
  powerCancel.value = withSpring(armed ? 1 : 0, PUNCH_SPRING);
  if (haptic) selectHaptic();
}

/**
 * Botão power virtual do Hubby: a única forma de ele começar a ouvir.
 * Toque: abre e ouve (para no 2º toque ou no silêncio). Segurar: ouve
 * enquanto aperta e manda ao soltar. Fica parado no mesmo lugar.
 */
export function HubbyPowerButton() {
  const { height } = useWindowDimensions();
  const { open } = useHubby();

  const tabStyle = useAnimatedStyle(() => {
    const g = powerGrow.value;
    const o = openProgress.value;
    // Tamanho parado e crescido: da home (fino) ao Hubby aberto (maior).
    const restW = REST.width + (OPEN.width - REST.width) * o;
    const restH = REST.height + (OPEN.height - REST.height) * o;
    const grownW = GROWN.width + (OPEN_GROWN.width - GROWN.width) * o;
    const grownH = GROWN.height + (OPEN_GROWN.height - GROWN.height) * o;
    const h = restH + (grownH - restH) * g;
    return {
      borderRadius: RADIUS + (OPEN_RADIUS - RADIUS) * o,
      width:
        restW +
        (grownW - restW) * g +
        PRESS_EXTRA * powerPress.value +
        OFFSCREEN +
        BORDER,
      height: h + BORDER * 2,
      top: (TOUCH.height - h) / 2 - BORDER,
    };
  });
  const iconStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, openProgress.value * 2 - 1),
    transform: [{ scale: 1 + 0.15 * powerGrow.value }],
  }));
  // Microfone ↔ X (arrastou pra cancelar).
  const micStyle = useAnimatedStyle(() => ({ opacity: 1 - powerCancel.value }));
  const xStyle = useAnimatedStyle(() => ({
    opacity: powerCancel.value,
    transform: [{ rotate: `${(1 - powerCancel.value) * -90}deg` }],
  }));

  const hold = useLongPressGesture({
    minDuration: HOLD_MS,
    // O dedo escorrega um pouco antes de ativar: não falha por isso. Depois
    // de ativo, pode andar à vontade (o arrasto pra cancelar vem do pan).
    maxDistance: 80,
    runOnJS: true,
    onBegin: () => {
      setCancelArmed(false, false);
      press();
    },
    onActivate: holdPower,
    onDeactivate: () => {
      if (cancelArmed) cancelPower();
      else releasePower();
      setCancelArmed(false, false);
    },
    onFinalize: unpress,
  });

  // Só acompanha o dedo; arma o cancelamento passando de CANCEL_DX pra esquerda.
  const drag = usePanGesture({
    minDistance: 10,
    runOnJS: true,
    onUpdate: (e) => {
      if (isHoldListening()) setCancelArmed(e.translationX < -CANCEL_DX);
    },
  });

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (!e.canceled) pressPower();
    },
  });

  // Soltou antes de HOLD_MS → toque; segurou → falar enquanto aperta
  // (arrastando junto, pra poder cancelar).
  const holdAndDrag = useSimultaneousGestures(hold, drag);
  const gesture = useCompetingGestures(holdAndDrag, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="button"
        accessibilityLabel="Hubby"
        accessibilityHint="Toque para falar ou segure enquanto fala. Arraste para a esquerda para cancelar."
        style={{
          position: "absolute",
          right: 0,
          top: powerCenterY(height) - TOUCH.height / 2,
          width: open ? TOUCH_OPEN_WIDTH : TOUCH.width,
          height: TOUCH.height,
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              right: -OFFSCREEN,
              backgroundColor: POWER_COLOR,
              borderWidth: BORDER,
              borderColor: colors.papel,
            },
            tabStyle,
          ]}
        >
          {/* Centralizado na parte visível (a direita da aba passa da borda da tela). */}
          <Animated.View
            style={[ICON_BOX, { right: OFFSCREEN - BORDER }, iconStyle]}
          >
            <Animated.View style={[ICON_BOX, micStyle]}>
              <SymbolView
                name="mic.fill"
                size={15}
                weight="semibold"
                tintColor="#fff"
              />
            </Animated.View>
            <Animated.View style={[ICON_BOX, xStyle]}>
              <SymbolView
                name="xmark"
                size={15}
                weight="bold"
                tintColor="#fff"
              />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const ICON_BOX = {
  position: "absolute",
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
  alignItems: "center",
  justifyContent: "center",
} as const;
