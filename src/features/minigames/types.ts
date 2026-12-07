import type { ComponentType } from "react";

/** Botões físicos do controle. */
export type GameButton = "up" | "down" | "left" | "right" | "a" | "b" | "start" | "select";

export type Direction = Extract<GameButton, "up" | "down" | "left" | "right">;

/**
 * Um aperto de botão. `repeat` = auto-repetição de uma direção segurada
 * (o jogo decide se aceita: ex. o Tetris anda pro lado, mas não gira).
 */
export type GameInput = { button: GameButton; repeat: boolean };

/** O que a tela do jogo recebe. Botões chegam via `useGameInput`. */
export type GameScreenProps = {
  /** Volta pra lista de jogos. */
  exit: () => void;
  /**
   * Respiros da tela (topo = abaixo da Dynamic Island). Jogos `fullBleed`
   * usam pra posicionar o placar; os outros já recebem a área com margem.
   */
  insets: { top: number; bottom: number };
};

/** Um minigame. Registre em `games.ts`. */
export type Minigame = {
  key: string;
  title: string;
  /** Cor do bloco na lista. */
  color: string;
  /** Linha curta sob o título na lista (ex.: controles). */
  subtitle?: string;
  Screen: ComponentType<GameScreenProps>;
  /** Ocupa o deck inteiro (até as bordas e atrás da ilha), sem margens. */
  fullBleed?: boolean;
};
