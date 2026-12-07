import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { holdHaptic, swipeHaptic } from "../../../../../modules/touch-haptics";
import { useGameInput } from "../../minigames-store";
import type { GameScreenProps } from "../../types";
import {
  COLS,
  dropDistance,
  gravityMs,
  hardDrop,
  move,
  newGame,
  rotate,
  ROWS,
  shapeOf,
  softDrop,
  tick,
  togglePause,
  type PieceType,
  type TetrisState,
} from "./engine";

const PIECE_COLOR: Record<PieceType, string> = {
  I: colors.ceu,
  O: colors.limao,
  T: colors.lavanda,
  S: colors.verde,
  Z: colors.rosa,
  J: colors.areia,
  L: colors.laranja,
};

// Largura da coluna da direita (próxima peça e placar).
const SIDE = 84;
const GAP = 14;
// Borda interna do poço.
const WALL = 2;

/**
 * ←/→ move · ↓ desce · ↑ queda direta · A gira ↻ · B gira ↺
 * Start pausa (ou recomeça no fim) · Select volta pra lista.
 */
export function TetrisGame({ exit }: GameScreenProps) {
  const [game, setGame] = useState(newGame);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const update = (fn: (s: TetrisState) => TetrisState) => setGame(fn);

  useGameInput(({ button, repeat }) => {
    if (button === "select") return exit();
    if (game.over) {
      if (!repeat && (button === "a" || button === "start")) setGame(newGame());
      return;
    }
    switch (button) {
      case "left":
        return update((s) => move(s, -1));
      case "right":
        return update((s) => move(s, 1));
      case "down":
        return update(softDrop);
      case "up":
        if (!repeat) update(hardDrop);
        return;
      case "a":
        return update((s) => rotate(s, 1));
      case "b":
        return update((s) => rotate(s, -1));
      case "start":
        return update(togglePause);
    }
  });

  // Gravidade.
  const running = !game.over && !game.paused;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setGame(tick), gravityMs(game.level));
    return () => clearInterval(id);
  }, [running, game.level]);

  // Vibra ao limpar linhas e no fim do jogo.
  const lastLines = useRef(0);
  useEffect(() => {
    if (game.lines > lastLines.current) swipeHaptic();
    lastLines.current = game.lines;
  }, [game.lines]);
  useEffect(() => {
    if (game.over) holdHaptic();
  }, [game.over]);

  const cell = Math.floor(Math.min((size.height - 2 * WALL) / ROWS, (size.width - SIDE - GAP - 2 * WALL) / COLS));

  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {cell > 0 && (
        <View style={{ flexDirection: "row", gap: GAP }}>
          <Well game={game} cell={cell} />
          <Side game={game} />
        </View>
      )}
    </View>
  );
}

function Well({ game, cell }: { game: TetrisState; cell: number }) {
  const { board, piece } = game;
  const ghostY = piece.y + dropDistance(board, piece);

  // Peça atual e sombra por cima do tabuleiro.
  const live = new Map<number, { type: PieceType; ghost: boolean }>();
  piece.matrix.forEach((row, r) =>
    row.forEach((on, c) => {
      if (!on) return;
      const x = piece.x + c;
      if (ghostY + r >= 0) live.set((ghostY + r) * COLS + x, { type: piece.type, ghost: true });
      if (piece.y + r >= 0) live.set((piece.y + r) * COLS + x, { type: piece.type, ghost: false });
    }),
  );

  return (
    <View
      style={{
        width: cell * COLS + 2 * WALL,
        height: cell * ROWS + 2 * WALL,
        padding: WALL,
        backgroundColor: "#141414",
      }}>
      {board.map((row, y) => (
        <View key={y} style={{ flexDirection: "row" }}>
          {row.map((fixed, x) => {
            const overlay = live.get(y * COLS + x);
            const type = overlay && !overlay.ghost ? overlay.type : fixed;
            return (
              <Cell
                key={x}
                size={cell}
                color={type ? PIECE_COLOR[type] : undefined}
                ghost={!type && overlay?.ghost ? PIECE_COLOR[overlay.type] : undefined}
              />
            );
          })}
        </View>
      ))}
      <Overlay game={game} />
    </View>
  );
}

function Cell({ size, color, ghost }: { size: number; color?: string; ghost?: string }) {
  return (
    <View style={{ width: size, height: size, padding: 1 }}>
      <View
        style={{
          flex: 1,
          backgroundColor: color ?? "transparent",
          borderWidth: ghost ? 1 : 0,
          borderColor: ghost,
          opacity: ghost ? 0.5 : 1,
        }}
      />
    </View>
  );
}

function Overlay({ game }: { game: TetrisState }) {
  if (!game.over && !game.paused) return null;
  return (
    <View
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.72)",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
      }}>
      <Text style={{ color: game.over ? colors.rosa : "#fff", fontSize: 18, fontWeight: "700" }}>
        {game.over ? "FIM DE JOGO" : "PAUSA"}
      </Text>
      <Text style={{ color: colors.tinta3, fontSize: 9, textAlign: "center", lineHeight: 15 }}>
        {game.over ? "A · DE NOVO" : "START · VOLTAR"}
        {"\n"}SELECT · SAIR
      </Text>
    </View>
  );
}

function Side({ game }: { game: TetrisState }) {
  return (
    <View style={{ width: SIDE, gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Label>PRÓXIMA</Label>
        <Preview type={game.queue[0]} />
      </View>
      <Stat label="PONTOS" value={game.score} />
      <Stat label="LINHAS" value={game.lines} />
      <Stat label="NÍVEL" value={game.level} />
    </View>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={{ color: colors.tinta3, fontSize: 9 }}>{children}</Text>;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ gap: 2 }}>
      <Label>{label}</Label>
      <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}

const PREVIEW_CELL = 14;

function Preview({ type }: { type: PieceType }) {
  // Só as linhas com bloco, pra peça ficar centralizada na caixa.
  const rows = shapeOf(type).filter((row) => row.some(Boolean));
  return (
    <View
      style={{
        height: PREVIEW_CELL * 2 + 20,
        backgroundColor: "#141414",
        alignItems: "center",
        justifyContent: "center",
      }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row" }}>
          {row.map((on, c) => (
            <Cell key={c} size={PREVIEW_CELL} color={on ? PIECE_COLOR[type] : undefined} />
          ))}
        </View>
      ))}
    </View>
  );
}
