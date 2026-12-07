import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { selectHaptic } from "../../../../modules/touch-haptics";
import { games } from "../games";
import { HubLogo } from "./hub-logo";
import { closeMinigames, exitGame, playGame, select, useGameInput, useMinigames } from "../minigames-store";

/**
 * Conteúdo da tela: boot ao ligar, depois a lista de jogos ou o jogo escolhido.
 * `top` empurra o conteúdo pra baixo da Dynamic Island.
 */
export function GameHost({ top }: { top: number }) {
  const { playing } = useMinigames();
  const [booted, setBooted] = useState(false);
  const game = games.find((g) => g.key === playing);

  // Margens só pra lista e jogos normais; `fullBleed` vai até as bordas.
  const padded = { flex: 1, paddingTop: top, paddingBottom: BOTTOM, paddingHorizontal: 16 };

  return (
    <View style={game?.fullBleed ? { flex: 1 } : padded}>
      {!booted ? (
        <Boot onDone={() => setBooted(true)} />
      ) : game ? (
        <Animated.View key={game.key} entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ flex: 1 }}>
          <game.Screen exit={exitGame} insets={{ top, bottom: BOTTOM }} />
        </Animated.View>
      ) : (
        <Animated.View key="list" entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ flex: 1 }}>
          <GameList />
        </Animated.View>
      )}
    </View>
  );
}

const BOTTOM = 20;

// O logo desce do topo até o meio, para, "ding", e entra a lista.
// A ou Start pulam.
const SCROLL_MS = 1100;
const HOLD_MS = 900;
// Meia altura do logo, pra ele começar todo acima da tela.
const LOGO_HALF = 60;

function Boot({ onDone }: { onDone: () => void }) {
  const [height, setHeight] = useState(0);
  const [shine, setShine] = useState(0);
  const y = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!height) return;
    y.set(withTiming(1, { duration: SCROLL_MS, easing: Easing.linear }));
    const ding = () => {
      selectHaptic();
      setShine((n) => n + 1);
    };
    timers.current = [setTimeout(ding, SCROLL_MS), setTimeout(onDone, SCROLL_MS + HOLD_MS)];
    return () => timers.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  useGameInput(({ button, repeat }) => {
    if (repeat || (button !== "a" && button !== "start")) return;
    timers.current.forEach(clearTimeout);
    onDone();
  });

  // Do topo (fora da tela) até o centro.
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (-height / 2 - LOGO_HALF) * (1 - y.value) }],
  }));

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.View style={logoStyle}>
        <HubLogo shine={shine} />
      </Animated.View>
    </View>
  );
}

// ↑/↓ escolhe · A/Start joga · B/Select desliga o console.
// Estilo de emulador: cantos retos, linha selecionada invertida e cursor piscando.
function GameList() {
  const { selected } = useMinigames();
  const blink = useBlink();

  useGameInput(({ button, repeat }) => {
    if (button === "up") select(Math.max(selected - 1, 0));
    else if (button === "down") select(Math.min(selected + 1, games.length - 1));
    else if (repeat) return;
    else if (button === "a" || button === "start") {
      const game = games[selected];
      if (game) playGame(game.key);
    } else if (button === "b" || button === "select") closeMinigames();
  });

  return (
    <View style={{ flex: 1, paddingTop: 16 }}>
      <View style={{ flex: 1 }}>
        {games.map((game, i) => {
          const active = i === selected;
          const ink = active ? colors.tinta : "#fff";
          return (
            <View
              key={game.key}
              style={{
                flexDirection: "row",
                alignItems: "center",
                height: 48,
                paddingHorizontal: 10,
                gap: 12,
                backgroundColor: active ? game.color : "transparent",
              }}>
              <Text style={{ width: 10, color: ink, fontSize: 10, opacity: active && blink ? 1 : 0 }}>▶</Text>
              <Text style={{ color: active ? colors.tinta : colors.tinta2, fontSize: 10, fontVariant: ["tabular-nums"] }}>
                {String(i + 1).padStart(2, "0")}
              </Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: ink, fontSize: 14, fontWeight: "700", letterSpacing: 1 }}>
                  {game.title.toUpperCase()}
                </Text>
                {game.subtitle && (
                  <Text style={{ color: active ? colors.tinta : colors.tinta3, fontSize: 7, letterSpacing: 1, opacity: 0.7 }}>
                    {game.subtitle.toUpperCase()}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
        <Key letter="A" color={colors.lavanda} label="JOGAR" />
        <Key letter="B" color={colors.verde} label="SAIR" />
      </View>
    </View>
  );
}

function Key({ letter, color, label }: { letter: string; color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 16, height: 16, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.tinta, fontSize: 9, fontWeight: "700" }}>{letter}</Text>
      </View>
      <Text style={{ color: colors.tinta2, fontSize: 8, letterSpacing: 1 }}>{label}</Text>
    </View>
  );
}

// Liga e desliga a cada BLINK_MS, como o cursor de um terminal.
const BLINK_MS = 450;

function useBlink() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setOn((v) => !v), BLINK_MS);
    return () => clearInterval(id);
  }, []);
  return on;
}
