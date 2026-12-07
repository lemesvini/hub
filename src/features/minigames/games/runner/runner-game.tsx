import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { holdHaptic, swipeHaptic } from "../../../../../modules/touch-haptics";
import { useGameInput } from "../../minigames-store";
import type { GameScreenProps } from "../../types";
import { Clouds, Dirt, Ground, Hills, HILLS_FAR, HILLS_NEAR, Scroll, Sky, TILE_COLS } from "./scenery";
import { duck, isDucking, jump, newRun, PLAYER_X, playerBox, scoreOf, step, type Obstacle, type Phase, type RunnerState } from "./engine";

// Largura do deck em células (define o tamanho do bloco); o chão fica a
// GROUND_AT da altura: céu em cima, terra embaixo.
const COLS = 24;
const GROUND_AT = 0.64;
const OBSTACLE_COLORS = [colors.ceu, colors.verde, colors.rosa, colors.lavanda, colors.limao];
// Parallax: quanto cada camada anda em relação ao chão.
const CLOUDS_SPEED = 0.05;
const FAR_SPEED = 0.2;
const NEAR_SPEED = 0.45;
// Um "ding" a cada tantos pontos.
const MILESTONE = 100;

// Recorde enquanto o app está aberto.
let best = 0;

// O que a tela desenha: cópia do estado do motor, tirada a cada frame
// (o motor muda o estado no lugar, fora do render).
type Snapshot = {
  phase: Phase;
  y: number;
  dist: number;
  score: number;
  best: number;
  obstacles: Obstacle[];
  player: { w: number; h: number };
  ducking: boolean;
};

function snapshot(s: RunnerState, now: number): Snapshot {
  return {
    phase: s.phase,
    y: s.y,
    dist: s.dist,
    score: scoreOf(s),
    best,
    obstacles: s.obstacles.map((o) => ({ ...o })),
    player: playerBox(s, now),
    ducking: isDucking(s, now),
  };
}

/**
 * A / ↑ / B pula · ↓ abaixa (no ar, cai rápido) · Start pausa ·
 * Select volta pra lista. No fim, A recomeça.
 */
export function BlockRunGame({ exit, insets }: GameScreenProps) {
  const [initial] = useState(newRun);
  const game = useRef(initial);
  const [view, setView] = useState(() => snapshot(initial, 0));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const cell = Math.floor(size.width / COLS);
  const cols = cell ? size.width / cell : COLS;
  const phase = view.phase;

  const publish = () => setView(snapshot(game.current, Date.now()));
  const set = (next: Phase) => {
    game.current.phase = next;
    publish();
  };

  useGameInput(({ button, repeat }) => {
    const g = game.current;
    if (button === "select") return exit();
    if (button === "down") {
      if (g.phase === "running") duck(g, Date.now());
      return;
    }
    if (repeat) return;
    const jumpKey = button === "a" || button === "up" || button === "b";

    if (g.phase === "ready" && jumpKey) {
      jump(g);
      set("running");
    } else if (g.phase === "over" && (button === "a" || button === "start")) {
      game.current = newRun();
      publish();
    } else if (g.phase === "running") {
      if (jumpKey) jump(g);
      else if (button === "start") set("paused");
    } else if (g.phase === "paused" && button === "start") {
      set("running");
    }
  });

  // Laço do jogo: um passo por frame enquanto corre.
  useEffect(() => {
    if (phase !== "running") return;
    let raf = 0;
    let last = performance.now();
    let milestone = Math.floor(scoreOf(game.current) / MILESTONE);
    const loop = (t: number) => {
      const g = game.current;
      step(g, Math.min((t - last) / 1000, 0.05), Date.now(), cols, OBSTACLE_COLORS);
      last = t;
      const score = scoreOf(g);
      if (Math.floor(score / MILESTONE) > milestone) {
        milestone = Math.floor(score / MILESTONE);
        swipeHaptic();
      }
      if (g.phase === "over") {
        best = Math.max(best, score);
        holdHaptic();
        setView(snapshot(g, Date.now()));
        return;
      }
      setView(snapshot(g, Date.now()));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, cols]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {cell > 0 && <Field game={view} cell={cell} width={size.width} height={size.height} top={insets.top} />}
      <View style={{ position: "absolute", top: insets.top, right: 28, flexDirection: "row", gap: 22 }}>
        <Stat label="RECORDE" value={view.best} />
        <Stat label="PONTOS" value={view.score} />
      </View>
    </View>
  );
}

/** O deck inteiro: céu, colinas, chão com terra embaixo, obstáculos e o jogador. */
function Field({ game, cell, width, height, top }: { game: Snapshot; cell: number; width: number; height: number; top: number }) {
  const ground = Math.round((height / cell) * GROUND_AT) * cell;
  const depth = Math.ceil((height - ground) / cell);
  const tileWidth = TILE_COLS * cell;
  const traveled = game.dist * cell;
  const { player, ducking } = game;

  // Gerado uma vez por tamanho; a cada frame só muda o deslocamento.
  const scenery = useMemo(
    () => ({
      sky: <Sky width={width} horizon={ground} cell={cell} top={top} />,
      clouds: <Clouds cell={cell} top={top} />,
      far: <Hills cell={cell} base={ground} seed={3} min={3} max={8} color={HILLS_FAR} />,
      near: <Hills cell={cell} base={ground} seed={5} min={1} max={4} color={HILLS_NEAR} />,
      dirt: <Dirt width={width} top={ground} height={height - ground} />,
      ground: <Ground cell={cell} top={ground} depth={depth} />,
    }),
    [width, height, cell, ground, depth, top],
  );
  const scroll = (speed: number) => (traveled * speed) % tileWidth;

  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      {scenery.sky}
      <Scroll offset={scroll(CLOUDS_SPEED)} tileWidth={tileWidth}>
        {scenery.clouds}
      </Scroll>
      <Scroll offset={scroll(FAR_SPEED)} tileWidth={tileWidth}>
        {scenery.far}
      </Scroll>
      <Scroll offset={scroll(NEAR_SPEED)} tileWidth={tileWidth}>
        {scenery.near}
      </Scroll>
      {scenery.dirt}
      <Scroll offset={scroll(1)} tileWidth={tileWidth}>
        {scenery.ground}
      </Scroll>

      {game.obstacles.map((o) => (
        <Blocks
          key={o.id}
          left={o.x * cell}
          top={ground - (o.lift + o.h) * cell}
          w={o.w}
          h={o.h}
          cell={cell}
          color={o.color}
        />
      ))}

      <Blocks
        left={PLAYER_X * cell}
        top={ground - (game.y + player.h) * cell}
        w={player.w}
        h={player.h}
        cell={cell}
        color={game.phase === "over" ? colors.tinta2 : colors.laranja}
        eye={!ducking || game.y > 0 ? "top" : "front"}
      />

      <Overlay phase={game.phase} />
    </View>
  );
}

// Bloco igual às peças do Tetris; o jogador tem um "olho" na célula da frente.
function Blocks({
  left,
  top,
  w,
  h,
  cell,
  color,
  eye,
}: {
  left: number;
  top: number;
  w: number;
  h: number;
  cell: number;
  color: string;
  eye?: "top" | "front";
}) {
  return (
    <View style={{ position: "absolute", left, top }}>
      {Array.from({ length: h }, (_, r) => (
        <View key={r} style={{ flexDirection: "row" }}>
          {Array.from({ length: w }, (_, c) => (
            <View key={c} style={{ width: cell, height: cell, padding: 1 }}>
              <View style={{ flex: 1, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
                {eye && r === 0 && c === w - 1 && (
                  <View style={{ width: cell * 0.3, height: cell * 0.3, backgroundColor: colors.tinta }} />
                )}
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const OVERLAY: Record<Phase, { title: string; hint: string; color: string } | null> = {
  ready: { title: "PRONTO", hint: "A · PULAR\n↓ · ABAIXAR", color: "#fff" },
  paused: { title: "PAUSA", hint: "START · VOLTAR\nSELECT · SAIR", color: "#fff" },
  over: { title: "FIM DE JOGO", hint: "A · DE NOVO\nSELECT · SAIR", color: colors.rosa },
  running: null,
};

function Overlay({ phase }: { phase: Phase }) {
  const content = OVERLAY[phase];
  if (!content) return null;
  return (
    <View
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.6)",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
      }}>
      <Text style={{ color: content.color, fontSize: 18, fontWeight: "700" }}>{content.title}</Text>
      <Text style={{ color: colors.tinta3, fontSize: 9, textAlign: "center", lineHeight: 15 }}>{content.hint}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ gap: 2, alignItems: "flex-end" }}>
      <Text style={{ color: colors.tinta3, fontSize: 9 }}>{label}</Text>
      <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {String(value).padStart(5, "0")}
      </Text>
    </View>
  );
}
