// Motor do Tetris: funções puras sobre o estado. Sem React, sem tempo —
// quem chama decide quando dar `tick` (gravidade).

export const COLS = 10;
export const ROWS = 20;

export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

/** Grade de células: null = vazio, senão o tipo da peça que ficou ali. */
export type Board = (PieceType | null)[][];

type Matrix = number[][];

export type Piece = { type: PieceType; matrix: Matrix; x: number; y: number };

export type TetrisState = {
  board: Board;
  piece: Piece;
  /** Próximas peças (a primeira é a da vez seguinte). */
  queue: PieceType[];
  bag: PieceType[];
  score: number;
  lines: number;
  level: number;
  over: boolean;
  paused: boolean;
};

const SHAPES: Record<PieceType, Matrix> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

export function shapeOf(type: PieceType) {
  return SHAPES[type];
}

// Pontos por linhas limpas de uma vez (× nível).
const LINE_SCORE = [0, 100, 300, 500, 800];
const LINES_PER_LEVEL = 10;

/** Intervalo da gravidade no nível dado. */
export function gravityMs(level: number) {
  return Math.max(70, 800 - (level - 1) * 75);
}

// Saco de 7: cada peça aparece uma vez a cada 7, embaralhadas.
function newBag(): PieceType[] {
  const bag: PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function spawnPiece(type: PieceType): Piece {
  const matrix = SHAPES[type];
  return { type, matrix, x: Math.floor((COLS - matrix[0].length) / 2), y: type === "I" ? -1 : 0 };
}

function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<PieceType | null>(COLS).fill(null));
}

export function newGame(): TetrisState {
  let bag = newBag();
  const take = () => {
    if (bag.length === 0) bag = newBag();
    return bag.pop()!;
  };
  const first = take();
  const queue = [take(), take(), take()];
  return {
    board: emptyBoard(),
    piece: spawnPiece(first),
    queue,
    bag,
    score: 0,
    lines: 0,
    level: 1,
    over: false,
    paused: false,
  };
}

export function collides(board: Board, piece: Piece, dx = 0, dy = 0, matrix = piece.matrix) {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (!matrix[r][c]) continue;
      const x = piece.x + c + dx;
      const y = piece.y + r + dy;
      if (x < 0 || x >= COLS || y >= ROWS) return true;
      if (y >= 0 && board[y][x]) return true;
    }
  }
  return false;
}

function rotateMatrix(m: Matrix, dir: 1 | -1): Matrix {
  const n = m.length;
  return m.map((row, r) => row.map((_, c) => (dir === 1 ? m[n - 1 - c][r] : m[c][n - 1 - r])));
}

const playing = (s: TetrisState) => !s.over && !s.paused;

export function move(s: TetrisState, dx: number): TetrisState {
  if (!playing(s) || collides(s.board, s.piece, dx, 0)) return s;
  return { ...s, piece: { ...s.piece, x: s.piece.x + dx } };
}

// Chutes simples: tenta no lugar, depois desloca pros lados e um pra cima.
const KICKS: [number, number][] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [-2, 0],
  [2, 0],
  [0, -1],
];

export function rotate(s: TetrisState, dir: 1 | -1): TetrisState {
  if (!playing(s) || s.piece.type === "O") return s;
  const matrix = rotateMatrix(s.piece.matrix, dir);
  for (const [dx, dy] of KICKS) {
    if (!collides(s.board, s.piece, dx, dy, matrix)) {
      return { ...s, piece: { ...s.piece, matrix, x: s.piece.x + dx, y: s.piece.y + dy } };
    }
  }
  return s;
}

/** Gravidade: desce uma linha ou trava a peça. */
export function tick(s: TetrisState): TetrisState {
  if (!playing(s)) return s;
  if (!collides(s.board, s.piece, 0, 1)) return { ...s, piece: { ...s.piece, y: s.piece.y + 1 } };
  return lock(s);
}

/** Descida suave: 1 ponto por linha. */
export function softDrop(s: TetrisState): TetrisState {
  if (!playing(s)) return s;
  if (collides(s.board, s.piece, 0, 1)) return lock(s);
  return { ...s, score: s.score + 1, piece: { ...s.piece, y: s.piece.y + 1 } };
}

/** Queda direta: 2 pontos por linha. */
export function hardDrop(s: TetrisState): TetrisState {
  if (!playing(s)) return s;
  const distance = dropDistance(s.board, s.piece);
  return lock({ ...s, score: s.score + distance * 2, piece: { ...s.piece, y: s.piece.y + distance } });
}

/** Quantas linhas a peça cai até encostar (pra sombra e queda direta). */
export function dropDistance(board: Board, piece: Piece) {
  let d = 0;
  while (!collides(board, piece, 0, d + 1)) d++;
  return d;
}

export function togglePause(s: TetrisState): TetrisState {
  return s.over ? s : { ...s, paused: !s.paused };
}

function lock(s: TetrisState): TetrisState {
  const board = s.board.map((row) => row.slice());
  let toppedOut = false;
  s.piece.matrix.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (!cell) return;
      const y = s.piece.y + r;
      if (y < 0) toppedOut = true;
      else board[y][s.piece.x + c] = s.piece.type;
    }),
  );

  const kept = board.filter((row) => row.some((cell) => !cell));
  const cleared = ROWS - kept.length;
  while (kept.length < ROWS) kept.unshift(Array<PieceType | null>(COLS).fill(null));

  const lines = s.lines + cleared;
  const level = Math.floor(lines / LINES_PER_LEVEL) + 1;

  let bag = s.bag;
  if (bag.length === 0) bag = newBag();
  bag = bag.slice();
  const [nextType, ...rest] = s.queue;
  const queue = [...rest, bag.pop()!];
  const piece = spawnPiece(nextType);

  return {
    ...s,
    board: kept,
    piece,
    queue,
    bag,
    lines,
    level,
    score: s.score + LINE_SCORE[cleared] * s.level,
    over: toppedOut || collides(kept, piece),
  };
}
