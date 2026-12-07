// Motor do Block Run: corredor infinito. Tudo em "células" (o tamanho em pt é
// decidido na tela), pra física não depender do tamanho do aparelho.

export type Phase = "ready" | "running" | "paused" | "over";

export type Obstacle = {
  id: number;
  /** Borda esquerda, em células a partir da esquerda do campo. */
  x: number;
  w: number;
  h: number;
  /** Altura da base acima do chão (0 = no chão; > 0 = voando). */
  lift: number;
  color: string;
};

export type RunnerState = {
  phase: Phase;
  /** Altura do jogador acima do chão e velocidade vertical. */
  y: number;
  vy: number;
  /** Abaixado até este instante (ms): cada ↓ estende. */
  duckUntil: number;
  speed: number;
  /** Distância percorrida (vira os pontos). */
  dist: number;
  obstacles: Obstacle[];
  /** Quanto falta andar até o próximo obstáculo. */
  untilNext: number;
  nextId: number;
};

export const PLAYER_X = 3;
const STAND = { w: 2, h: 2 };
const DUCK = { w: 3, h: 1 };

const GRAVITY = 200;
const JUMP = 50;
// Abaixar no ar cai mais rápido.
const FAST_FALL = 2.6;
// Um ↓ segura abaixado por esse tempo; segurar repete antes de acabar.
export const DUCK_MS = 220;

const START_SPEED = 16;
const MAX_SPEED = 40;
const ACCEL = 0.5;
// Barras voando só depois de pegar o jeito.
const FLYING_AFTER = 150;
// Folga na colisão, pra raspão não contar.
const INSET = 0.15;

export function newRun(): RunnerState {
  return {
    phase: "ready",
    y: 0,
    vy: 0,
    duckUntil: 0,
    speed: START_SPEED,
    dist: 0,
    obstacles: [],
    untilNext: 10,
    nextId: 0,
  };
}

export const scoreOf = (s: RunnerState) => Math.floor(s.dist / 2);

export function isDucking(s: RunnerState, now: number) {
  return now < s.duckUntil;
}

export function playerBox(s: RunnerState, now: number) {
  return isDucking(s, now) ? DUCK : STAND;
}

export function jump(s: RunnerState) {
  if (s.y === 0) s.vy = JUMP;
}

export function duck(s: RunnerState, now: number) {
  s.duckUntil = now + DUCK_MS;
}

function spawn(s: RunnerState, cols: number, colors: string[]): Obstacle {
  const color = colors[Math.floor(Math.random() * colors.length)];
  const base = { id: s.nextId++, x: cols + 1, color };
  if (s.dist > FLYING_AFTER && Math.random() < 0.3) {
    // Barra na altura da cabeça: abaixar passa por baixo, pular passa por cima.
    return { ...base, w: 3, h: 1, lift: 1.5 };
  }
  return { ...base, w: 1 + Math.floor(Math.random() * 2), h: 1 + Math.floor(Math.random() * 3), lift: 0 };
}

/** Avança `dt` segundos. Muda o estado no lugar (é chamado a cada frame). */
export function step(s: RunnerState, dt: number, now: number, cols: number, colors: string[]) {
  if (s.phase !== "running") return;

  s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * dt);
  const dx = s.speed * dt;
  s.dist += dx;

  const ducking = isDucking(s, now);
  s.vy -= GRAVITY * dt * (ducking && s.y > 0 ? FAST_FALL : 1);
  s.y += s.vy * dt;
  if (s.y <= 0) {
    s.y = 0;
    s.vy = 0;
  }

  for (const o of s.obstacles) o.x -= dx;
  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -1);

  s.untilNext -= dx;
  if (s.untilNext <= 0) {
    s.obstacles.push(spawn(s, cols, colors));
    // Mais rápido = mais espaço, pra sempre dar tempo de reagir.
    s.untilNext = s.speed * 0.6 + 6 + Math.random() * 14;
  }

  const p = playerBox(s, now);
  const px1 = PLAYER_X + INSET;
  const px2 = PLAYER_X + p.w - INSET;
  const py1 = s.y + INSET;
  const py2 = s.y + p.h - INSET;
  for (const o of s.obstacles) {
    if (px2 > o.x && px1 < o.x + o.w && py2 > o.lift && py1 < o.lift + o.h) {
      s.phase = "over";
      return;
    }
  }
}
