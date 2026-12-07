import { useEffect, useRef, useSyncExternalStore } from "react";
import type { GameButton, GameInput } from "./types";

export type MinigamesState = {
  /** O console está no lugar do deck + touchpad. */
  open: boolean;
  /** Animando a saída (deck encolhe, botões somem) antes de fechar. */
  closing: boolean;
  /** Jogo rodando; null = lista de jogos. */
  playing: string | null;
  /** Linha selecionada na lista (fica ao voltar de um jogo). */
  selected: number;
};

// Saída: a tela desliga, depois o controle desce e o deck encolhe.
export const POWER_OFF_MS = 340;
export const UNDOCK_MS = 280;
const CLOSE_MS = POWER_OFF_MS + UNDOCK_MS;

// Auto-repetição das direções seguradas: espera DAS e repete a cada ARR.
const DAS_MS = 170;
const ARR_MS = 50;

// ── Estado ───────────────────────────────────────────────────────────────
// Fora do React: o item do deck e o controle chamam as ações direto.

let state: MinigamesState = { open: false, closing: false, playing: null, selected: 0 };

const listeners = new Set<() => void>();

function setState(patch: Partial<MinigamesState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;

export function useMinigames() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

// ── Ações ────────────────────────────────────────────────────────────────

let closeTimer: ReturnType<typeof setTimeout> | null = null;

export function openMinigames() {
  if (closeTimer) clearTimeout(closeTimer);
  closeTimer = null;
  setState({ open: true, closing: false, playing: null });
}

export function closeMinigames() {
  if (!state.open || state.closing) return;
  releaseAll();
  setState({ closing: true });
  closeTimer = setTimeout(() => {
    closeTimer = null;
    setState({ open: false, closing: false, playing: null });
  }, CLOSE_MS);
}

export function select(index: number) {
  setState({ selected: index });
}

export function playGame(key: string) {
  releaseAll();
  setState({ playing: key });
}

export function exitGame() {
  releaseAll();
  setState({ playing: null });
}

// ── Entrada ──────────────────────────────────────────────────────────────
// Quem está na tela (a lista ou o jogo) registra um handler com
// useGameInput; o controle só aperta e solta botões.

type InputHandler = (input: GameInput) => void;

let handler: InputHandler | null = null;

const held = new Set<GameButton>();
const repeatTimers = new Map<GameButton, ReturnType<typeof setTimeout>>();

const isDirection = (b: GameButton) => b === "up" || b === "down" || b === "left" || b === "right";

function dispatch(input: GameInput) {
  if (!state.closing) handler?.(input);
}

/** Chamado pelo controle quando o dedo encosta num botão. */
export function pressButton(button: GameButton) {
  if (held.has(button)) return;
  held.add(button);
  dispatch({ button, repeat: false });
  if (!isDirection(button)) return;
  const repeat = () => {
    dispatch({ button, repeat: true });
    repeatTimers.set(button, setTimeout(repeat, ARR_MS));
  };
  repeatTimers.set(button, setTimeout(repeat, DAS_MS));
}

/** Chamado pelo controle quando o dedo sai do botão. */
export function releaseButton(button: GameButton) {
  held.delete(button);
  clearTimeout(repeatTimers.get(button));
  repeatTimers.delete(button);
}

// Trocar de tela solta tudo: a direção segurada não vaza pro próximo handler.
function releaseAll() {
  for (const button of [...held]) releaseButton(button);
}

/** Recebe os botões do controle enquanto o componente está montado. */
export function useGameInput(onInput: InputHandler) {
  const ref = useRef(onInput);
  useEffect(() => {
    ref.current = onInput;
  });
  useEffect(() => {
    const forward: InputHandler = (input) => ref.current(input);
    handler = forward;
    return () => {
      if (handler === forward) handler = null;
    };
  }, []);
}
