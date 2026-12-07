import { memo, useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { swipeHaptic } from "../../../../modules/touch-haptics";
import { POWER_OFF_MS, UNDOCK_MS, useMinigames } from "../minigames-store";
import { GameHost } from "./game-host";
import { GamePad } from "./game-pad";

const MARGIN = 4;
// Raio da tela do iPhone 15: o deck (margem 4, raio 50) já é concêntrico a ela.
const SCREEN_RADIUS = 54;
// Controle: afastado das bordas, com vão até o deck, e cantos de baixo
// concêntricos com a tela.
const PAD_SIDE = 8;
const PAD_BOTTOM = 10;
const PAD_GAP = 12;
const PAD_TOP_RADIUS = 32;
// Altura do deck (fração da tela): normal → console aberto.
const DECK_CLOSED = 0.6;
const DECK_OPEN = 0.72;
// Amortecimento crítico: chega sem passar do ponto, como um encaixe.
const SPRING = { damping: 28, stiffness: 200, mass: 1 };
const DOCKED_AT = 0.97;

// Liga como TV de tubo: traço que abre na horizontal, depois na vertical,
// e o clarão some revelando a imagem. Desliga ao contrário.
// Escala mínima em vez de 0: com escala 0 o iOS pode ignorar o transform e
// mostrar o clarão na tela inteira por um frame.
const LINE = 0.004;
const DOT = 0.002;
const CRT_COLOR = "#EEF3FF";

/**
 * Console no lugar do deck + touchpad. Abre depois que o item do deck subiu
 * (liftOnPress): o deck expande e o controle encaixa de baixo; no encaixe, a
 * tela liga. Fechando: a tela desliga, depois o controle desce e o deck volta.
 */
export function MinigamesView({ titleTop }: { titleTop: number }) {
  const { closing } = useMinigames();
  // Começa com a altura da janela: sem esperar o onLayout, não há um frame
  // vazio (que mostrava o fundo claro, como um clarão).
  const [height, setHeight] = useState(useWindowDimensions().height);
  const [powered, setPowered] = useState(false);
  // 0 = deck normal, 1 = console montado.
  const dock = useSharedValue(0);
  // Imagem da tela (0 = apagada) e o clarão do tubo.
  const power = useSharedValue(0);
  const crtX = useSharedValue(DOT);
  const crtY = useSharedValue(LINE);
  const crt = useSharedValue(0);

  const powerOn = () => {
    swipeHaptic();
    setPowered(true);
    crtX.set(withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }));
    crtY.set(withDelay(110, withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) })));
    crt.set(withSequence(withTiming(1, { duration: 0 }), withDelay(310, withTiming(0, { duration: 260 }))));
    power.set(withDelay(310, withTiming(1, { duration: 200 })));
  };

  useEffect(() => {
    if (closing) {
      // Imagem some num clarão que colapsa num traço e depois num ponto.
      power.set(withTiming(0, { duration: 90 }));
      crt.set(withSequence(withTiming(1, { duration: 90 }), withDelay(230, withTiming(0, { duration: 20 }))));
      crtY.set(withDelay(90, withTiming(LINE, { duration: 140, easing: Easing.in(Easing.cubic) })));
      crtX.set(withDelay(230, withTiming(DOT, { duration: 100, easing: Easing.in(Easing.quad) })));
      dock.set(withDelay(POWER_OFF_MS, withTiming(0, { duration: UNDOCK_MS })));
    } else {
      dock.set(withSpring(1, SPRING));
    }
  }, [closing, crt, crtX, crtY, dock, power]);

  // Encaixou ("clack"): a tela liga. Só na abertura — fechando, o dock só desce.
  useAnimatedReaction(
    () => dock.value >= DOCKED_AT,
    (docked, was) => {
      if (docked && was === false) scheduleOnRN(powerOn);
    },
  );

  const padHeight = height - MARGIN - height * DECK_OPEN - PAD_GAP - PAD_BOTTOM;

  const deckStyle = useAnimatedStyle(() => ({
    height: height * (DECK_CLOSED + (DECK_OPEN - DECK_CLOSED) * dock.value),
  }));
  const screenStyle = useAnimatedStyle(() => ({ opacity: power.value }));
  const crtStyle = useAnimatedStyle(() => ({
    opacity: crt.value,
    transform: [{ scaleX: crtX.value }, { scaleY: crtY.value }],
  }));
  // Fechado, o controle fica todo abaixo da borda da tela.
  const padStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - dock.value) * (padHeight + PAD_BOTTOM) }],
  }));

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.View
        style={[
          { marginTop: MARGIN, marginHorizontal: MARGIN, backgroundColor: "#000", borderRadius: 50, overflow: "hidden" },
          deckStyle,
        ]}>
        <Animated.View style={[{ flex: 1 }, screenStyle]}>{powered && <GameHost top={titleTop} />}</Animated.View>
        <Scanlines height={height * DECK_OPEN} />
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", inset: 0, backgroundColor: CRT_COLOR }, crtStyle]}
        />
      </Animated.View>

      <Animated.View
        style={[{ position: "absolute", left: PAD_SIDE, right: PAD_SIDE, bottom: PAD_BOTTOM, height: padHeight }, padStyle]}>
        <GamePad style={{ flex: 1 }} topRadius={PAD_TOP_RADIUS} bottomRadius={SCREEN_RADIUS - PAD_SIDE} />
      </Animated.View>
    </View>
  );
}

// Linhas de varredura: uma faixa escura a cada 3pt por cima da imagem.
const SCANLINE_STEP = 3;

const Scanlines = memo(function Scanlines({ height }: { height: number }) {
  const count = Math.ceil(height / SCANLINE_STEP);
  return (
    <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{ position: "absolute", top: i * SCANLINE_STEP, left: 0, right: 0, height: 1, backgroundColor: "rgba(0,0,0,0.28)" }}
        />
      ))}
    </View>
  );
});
