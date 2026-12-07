// Gera a "música de haptics" dos créditos (em loop) a partir de uma partitura:
// melodia, acordes e percussão viram batidas de vibração.
//
//   node scripts/credits-haptics.mjs
//
// Saída: src/features/credits/haptic-track.ts.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const BPM = 104;
const BEAT = 60 / BPM;
const BARS = 16;
const LOOP = BARS * 4 * BEAT; // ~36,9 s


// ── Partitura ─────────────────────────────────────────────────────────────
// Tema principal de Star Wars (em Dó): fanfarra A duas vezes, ponte B, e a
// descida C–B♭–A♭–G–F–E♭–D–C. As tercinas do fim voltam pro começo do loop.
// Melodia: por compasso, [nota, início (tempo), duração (tempos)].
const T = 1 / 3;
const [G3, A3, B3, C4, D4, Eb4, E4, F4, G4, Ab4, A4, Bb4, C5] = [55, 57, 59, 60, 62, 63, 64, 65, 67, 68, 69, 70, 72];
const triplet = (beat, notes) => notes.map((n, i) => [n, beat + i * T, T]);
const fed = [...triplet(0, [F4, E4, D4]), [C5, 1, 2], [G4, 3, 1]];
const bridge = [[A4, 0, 1.5], [A4, 1.5, 0.5], [F4, 2, 0.5], [E4, 2.5, 0.5], [D4, 3, 0.5], [C4, 3.5, 0.5]];
const bridgeTurn = (pickup) => [...triplet(0, [C4, D4, E4]), [D4, 1, 1], [A3, 2, 0.5], [B3, 2.5, 0.5], [pickup, 3, 0.75], [pickup, 3.75, 0.25]];
const melody = [
  // A
  [[C4, 0, 2], [G4, 2, 2]],
  fed,
  fed,
  [...triplet(0, [F4, E4, F4]), [D4, 1, 2], ...triplet(3, [G3, G3, G3])],
  // A'
  [[C4, 0, 2], [G4, 2, 2]],
  fed,
  fed,
  [...triplet(0, [F4, E4, F4]), [D4, 1, 2], [G4, 3, 0.75], [G4, 3.75, 0.25]],
  // B
  bridge,
  bridgeTurn(G4),
  bridge,
  [[G4, 0, 2], [D4, 2, 1], [G4, 3, 0.75], [G4, 3.75, 0.25]],
  bridge,
  bridgeTurn(G4),
  [[C5, 0, 2], ...triplet(2, [Bb4, Ab4, G4]), ...triplet(3, [F4, Eb4, D4])],
  [[C4, 0, 1], [G4, 1, 2], ...triplet(3, [G3, G3, G3])],
];

// Percussão: [tipo, compasso, tempo, força 0–1].
const drums = [];
for (let bar = 0; bar < BARS; bar++) {
  const section = Math.floor(bar / 4);
  drums.push(["timp", bar, 0, 1]);
  if (section === 0) drums.push(["timp", bar, 2, 0.8]);
  else {
    drums.push(["snare", bar, 1, 0.7], ["snare", bar, 3, 0.7]);
    drums.push(["timp", bar, 2.5, 0.55]);
  }
  // Rufos de tímpano crescendo no fim de cada seção.
  if (bar % 4 === 3) {
    for (let k = 0; k < 8; k++) drums.push(["roll", bar, 2 + k * 0.25, 0.3 + (k / 7) * 0.6]);
  }
}
for (const bar of [0, 8, 14]) drums.push(["crash", bar, 0, 1]);

const at = (bar, beat) => (bar * 4 + beat) * BEAT;

// ── Haptics ───────────────────────────────────────────────────────────────
// A melodia vira uma "melodia de toque": cada nota bate, com nitidez pelo
// tom (grave = abafado, agudo = seco) e, nas longas, um corpo que segura e
// some como o metal. Tambores por baixo dão o peso.
// [tempo (s), intensidade, nitidez, sustentação (s), intensidade do corpo]
const hits = [];
const r3 = (x) => Math.round(x * 1000) / 1000;
const LOW = G3;
const HIGH = C5;
// Dinâmica por seção (4 compassos cada): fanfarra, repetição, ponte, clímax.
const DYNAMICS = [1, 0.9, 0.85, 1];

melody.forEach((notes, bar) => {
  const dyn = DYNAMICS[Math.floor(bar / 4)];
  for (const [note, beat, len] of notes) {
    const pitch = Math.min(1, Math.max(0, (note - LOW) / (HIGH - LOW)));
    // Legato: a nota vibra a duração inteira, com um respiro antes da próxima.
    const sustain = Math.max(0.06, len * BEAT - 0.05);
    hits.push([at(bar, beat), dyn, 0.2 + 0.75 * pitch, sustain, (0.62 + 0.25 * pitch) * dyn]);
  }
});
for (const [kind, bar, beat, force] of drums) {
  const t = at(bar, beat);
  if (kind === "timp") hits.push([t, 1, 0.3, 0.22, force]);
  if (kind === "roll") hits.push([t, 0.5 + force * 0.5, 0.5, 0.1, 0.4 + force * 0.5]);
  if (kind === "snare") hits.push([t, 0.85, 1, 0.03, 0.6]);
  if (kind === "crash") hits.push([t, 1, 0.8, 1.4, 0.9]);
}
// Baixo: pulso grave no tempo 2 dos compassos sem tímpano ali.
for (let bar = 4; bar < BARS; bar++) hits.push([at(bar, 2), 0.75, 0.15, 0.25, 0.7]);
hits.sort((a, b) => a[0] - b[0]);

const track = `// Gerado por scripts/credits-haptics.mjs — não edite à mão.
// [tempo (s), intensidade, nitidez, sustentação (s), intensidade do corpo].
export const LOOP_SECONDS = ${LOOP};

export const HAPTIC_TRACK: readonly (readonly [number, number, number, number, number])[] = [
${hits.map((h) => `  [${h.map(r3).join(", ")}],`).join("\n")}
];
`;
writeFileSync(join(root, "src/features/credits/haptic-track.ts"), track);
console.log(`ok: ${LOOP}s, ${hits.length} haptics`);
