import { colors } from "@/theme/colors";
import type { ReactNode } from "react";
import { View } from "react-native";

// Cenário do Block Run, todo em blocos. As camadas são geradas uma vez (com
// semente fixa, então não mudam entre renders) e só deslizam: o pai passa o
// deslocamento a cada frame e os filhos memoizados não re-renderizam.

/** Largura de um ladrilho do cenário, em células. Repete lado a lado. */
export const TILE_COLS = 48;

// Céu de entardecer em faixas (do topo ao horizonte), como gradiente de 16 cores.
const SKY = ["#0A0820", "#110D2E", "#1A133E", "#25184C", "#341D58", "#482363", "#622A6A", "#7E336C"];
export const HILLS_FAR = "#2A1C4C";
export const HILLS_NEAR = "#18322B";
const GRASS = colors.verde;
const GRASS_DARK = "#0F6E3A";
const DIRT = ["#3A281C", "#312216", "#281B11", "#1F150D", "#17100A"];
const ROOT = "#6B4426";
const STONE = ["#4E4B52", "#3C3A40"];
const BONE = "#D8CEC2";

// Gerador com semente (mulberry32): mesmo cenário toda vez.
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const abs = (left: number, top: number, width: number, height: number, backgroundColor: string) => ({
  position: "absolute" as const,
  left,
  top,
  width,
  height,
  backgroundColor,
});

/**
 * Camada que desliza: dois ladrilhos iguais lado a lado, deslocados por
 * `offset` (pt, já reduzido ao tamanho de um ladrilho).
 */
export function Scroll({ offset, tileWidth, children }: { offset: number; tileWidth: number; children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: tileWidth * 2, flexDirection: "row", transform: [{ translateX: -offset }] }}>
      <View style={{ width: tileWidth }}>{children}</View>
      <View style={{ width: tileWidth }}>{children}</View>
    </View>
  );
}

/** Céu parado: faixas, estrelas e a lua. */
export function Sky({ width, horizon, cell, top }: { width: number; horizon: number; cell: number; top: number }) {
  const rand = random(7);
  const band = horizon / SKY.length;
  const stars = Array.from({ length: 34 }, () => ({
    x: rand() * width,
    y: rand() * horizon * 0.6,
    s: rand() < 0.2 ? 3 : 2,
    o: 0.35 + rand() * 0.65,
  }));
  // Lua: círculo de blocos (raio 2,5 células) com uma "cratera".
  const moonX = cell * 2;
  const moonY = top + cell * 3;
  const moon: [number, number][] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if ((r - 2) ** 2 + (c - 2) ** 2 <= 5) moon.push([r, c]);

  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height: horizon }}>
      {SKY.map((color, i) => (
        <View key={color} style={abs(0, i * band, width, band + 1, color)} />
      ))}
      {stars.map((s, i) => (
        <View key={i} style={[abs(s.x, s.y, s.s, s.s, "#fff"), { opacity: s.o }]} />
      ))}
      {moon.map(([r, c]) => (
        <View
          key={`${r}${c}`}
          style={abs(moonX + c * cell * 0.6, moonY + r * cell * 0.6, cell * 0.6, cell * 0.6, r === 1 && c === 3 ? "#C9CA6E" : colors.limao)}
        />
      ))}
    </View>
  );
}

/** Nuvens de blocos (um ladrilho). */
export function Clouds({ cell, top }: { cell: number; top: number }) {
  const rand = random(21);
  const unit = cell * 0.5;
  const clouds = Array.from({ length: 4 }, (_, i) => ({
    x: (i * TILE_COLS * cell) / 4 + rand() * cell * 6,
    y: top + cell * (5 + rand() * 7),
    w: 5 + Math.floor(rand() * 5),
  }));
  return (
    <>
      {clouds.map((c, i) => (
        <View key={i} style={{ position: "absolute", left: c.x, top: c.y, opacity: 0.55 }}>
          <View style={abs(unit * 2, 0, unit * (c.w - 3), unit, "#5B4688")} />
          <View style={abs(0, unit, unit * c.w, unit, "#5B4688")} />
        </View>
      ))}
    </>
  );
}

/** Colinas em degraus (um ladrilho). Altura em células, de `min` a `max`. */
export function Hills({ cell, base, seed, min, max, color }: { cell: number; base: number; seed: number; min: number; max: number; color: string }) {
  const rand = random(seed);
  const step = 2;
  const columns: number[] = [];
  let h = (min + max) / 2;
  for (let i = 0; i < TILE_COLS / step; i++) {
    h = Math.max(min, Math.min(max, h + Math.round((rand() - 0.5) * 3)));
    columns.push(h);
  }
  // Fecha o ladrilho na mesma altura em que começou, pra emenda não aparecer.
  columns[columns.length - 1] = columns[0];
  return (
    <>
      {columns.map((ch, i) => (
        <View key={i} style={abs(i * step * cell, base - ch * cell, step * cell + 1, ch * cell, color)} />
      ))}
    </>
  );
}

/** Faixas de terra paradas (só a cor muda com a profundidade). */
export function Dirt({ width, top, height }: { width: number; top: number; height: number }) {
  const band = height / DIRT.length;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top, width, height }}>
      {DIRT.map((color, i) => (
        <View key={color} style={abs(0, i * band, width, band + 1, color)} />
      ))}
    </View>
  );
}

/** Grama, raízes, pedras, osso e minhocas (um ladrilho, anda com o chão). */
export function Ground({ cell, top, depth }: { cell: number; top: number; depth: number }) {
  const rand = random(99);
  const W = TILE_COLS * cell;
  const parts: ReactNode[] = [];
  let k = 0;

  // Grama: faixa e folhinhas acima do chão.
  parts.push(<View key={k++} style={abs(0, top, W, cell * 0.45, GRASS)} />);
  parts.push(<View key={k++} style={abs(0, top + cell * 0.45, W, cell * 0.2, GRASS_DARK)} />);
  for (let i = 0; i < 40; i++) {
    const h = 3 + Math.floor(rand() * 6);
    parts.push(<View key={k++} style={abs(rand() * W, top - h, 2, h, GRASS)} />);
  }

  // Raízes: descem da grama em zigue-zague, às vezes com um galho.
  for (let i = 0; i < 6; i++) {
    let x = Math.floor(rand() * TILE_COLS) * cell;
    let y = top + cell * 0.65;
    const segments = 3 + Math.floor(rand() * 4);
    for (let s = 0; s < segments; s++) {
      const len = cell * (0.8 + rand() * 1.4);
      parts.push(<View key={k++} style={abs(x, y, 3, len, ROOT)} />);
      y += len;
      const side = (rand() < 0.5 ? -1 : 1) * cell * (0.4 + rand() * 0.8);
      parts.push(<View key={k++} style={abs(Math.min(x, x + side), y - 3, Math.abs(side) + 3, 3, ROOT)} />);
      if (rand() < 0.35) parts.push(<View key={k++} style={abs(x + side, y, 2, cell * 0.6, ROOT)} />);
      x += side;
    }
  }

  // Pedras: blocos cinza alinhados à grade, abaixo da primeira linha de terra.
  for (let i = 0; i < 9; i++) {
    const w = 1 + Math.floor(rand() * 2);
    const x = Math.floor(rand() * (TILE_COLS - w)) * cell;
    const y = top + cell * (2 + Math.floor(rand() * Math.max(1, depth - 3)));
    parts.push(<View key={k++} style={abs(x + 1, y + 1, w * cell - 2, cell - 2, STONE[i % 2])} />);
  }

  // Osso enterrado, lá embaixo.
  const bx = cell * (8 + rand() * 20);
  const by = top + cell * Math.max(4, depth - 3);
  const knob = cell * 0.45;
  parts.push(<View key={k++} style={abs(bx + knob * 0.6, by + knob * 0.3, cell * 2, knob * 0.5, BONE)} />);
  for (const dx of [0, cell * 2 + knob * 0.4]) {
    parts.push(<View key={k++} style={abs(bx + dx, by, knob, knob * 0.45, BONE)} />);
    parts.push(<View key={k++} style={abs(bx + dx, by + knob * 0.65, knob, knob * 0.45, BONE)} />);
  }

  // Minhocas: três quadradinhos em escada.
  for (let i = 0; i < 2; i++) {
    const wx = cell * (4 + rand() * 38);
    const wy = top + cell * (2.5 + rand() * Math.max(1, depth - 4));
    const u = cell * 0.35;
    [
      [0, u],
      [u, 0],
      [u * 2, u],
    ].forEach(([dx, dy]) => parts.push(<View key={k++} style={abs(wx + dx, wy + dy, u, u, colors.rosa)} />));
  }

  // Pontinhos claros na terra.
  for (let i = 0; i < 50; i++) {
    parts.push(<View key={k++} style={[abs(rand() * W, top + cell + rand() * cell * (depth - 1), 2, 2, "#fff"), { opacity: 0.06 }]} />);
  }

  return <>{parts}</>;
}
