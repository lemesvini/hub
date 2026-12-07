import { colors } from "@/theme/colors";
import { BlockRunGame } from "./games/runner/runner-game";
import { TetrisGame } from "./games/tetris/tetris-game";
import type { Minigame } from "./types";

// Jogos da lista, na ordem em que aparecem. Pra adicionar um: crie a pasta em
// games/<nome>, uma tela que recebe `GameScreenProps` e lê os botões com
// `useGameInput`, e registre aqui.
export const games: Minigame[] = [
  { key: "tetris", title: "Tetris", subtitle: "blocos que caem", color: colors.lavanda, Screen: TetrisGame },
  {
    key: "block-run",
    title: "Block Run",
    subtitle: "pule os blocos",
    color: colors.laranja,
    Screen: BlockRunGame,
    fullBleed: true,
  },
];
