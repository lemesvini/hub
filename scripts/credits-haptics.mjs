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

const BPM = 100;
const BEAT = 60 / BPM;
const BARS = 16;
const LOOP = BARS * 4 * BEAT; // 38,4 s


// ── Partitura ─────────────────────────────────────────────────────────────
// Melodia: por compasso, [nota, início (tempo), duração (tempos)].
const melody = [
  [[62, 0, 1.5], [69, 1.5, 0.5], [74, 2, 2]],
  [[74, 0, 0.75], [73, 0.75, 0.25], [74, 1, 1], [78, 2, 2]],
  [[79, 0, 1.5], [78, 1.5, 0.5], [76, 2, 1], [74, 3, 1]],
  [[76, 0, 3], [69, 3, 1]],
  [[78, 0, 1.5], [76, 1.5, 0.5], [74, 2, 1], [69, 3, 1]],
  [[71, 0, 1], [74, 1, 1], [78, 2, 2]],
  [[79, 0, 1], [78, 1, 0.5], [76, 1.5, 0.5], [74, 2, 1], [71, 3, 1]],
  [[73, 0, 2], [76, 2, 1], [81, 3, 1]],
  [[83, 0, 2], [81, 2, 1], [79, 3, 1]],
  [[81, 0, 1.5], [79, 1.5, 0.5], [78, 2, 1], [76, 3, 1]],
  [[78, 0, 1], [73, 1, 1], [81, 2, 2]],
  [[83, 0, 1], [81, 1, 0.5], [78, 1.5, 0.5], [74, 2, 2]],
  [[79, 0, 1], [83, 1, 1], [86, 2, 2]],
  [[85, 0, 1.5], [83, 1.5, 0.5], [81, 2, 2]],
  [[79, 0, 1], [78, 1, 1], [76, 2, 1], [79, 3, 1]],
  [[81, 0, 2], [69, 2, 0.5], [73, 2.5, 0.5], [76, 3, 0.5], [79, 3.5, 0.5]],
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
for (const bar of [0, 8, 12]) drums.push(["crash", bar, 0, 1]);

const at = (bar, beat) => (bar * 4 + beat) * BEAT;

// ── Haptics ───────────────────────────────────────────────────────────────
// A melodia vira uma "melodia de toque": cada nota bate, com nitidez pelo
// tom (grave = abafado, agudo = seco) e, nas longas, um corpo que segura e
// some como o metal. Tambores por baixo dão o peso.
// [tempo (s), intensidade, nitidez, sustentação (s), intensidade do corpo]
const hits = [];
const r3 = (x) => Math.round(x * 1000) / 1000;
const LOW = 62;
const HIGH = 86;
// Dinâmica por seção (4 compassos cada): abertura forte, tema, subida, clímax.
const DYNAMICS = [0.9, 0.8, 0.92, 1];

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
