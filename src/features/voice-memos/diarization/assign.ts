import type { SpeakerSegment, TranscriptWord } from "../types";

// Cruza as palavras (tempo de cada uma) com os trechos de cada pessoa. Regra
// nossa (docs/separacao-de-falantes.md), calculada na hora: dá pra ajustar sem
// reprocessar o áudio.

export type Turn = {
  speaker: number;
  /** `index` é a posição em `memo.words`, pro destaque do player. */
  words: { word: TranscriptWord; index: number }[];
};

/** Ilhas de até tantas palavras entre dois turnos da mesma pessoa viram ruído. */
const MAX_ISLAND = 2;

/** Turnos por pessoa, ou null se não houver 2+ pessoas (tela como antes). */
export function assignSpeakers(words: TranscriptWord[], segments: SpeakerSegment[]): Turn[] | null {
  if (!words.length || new Set(segments.map((s) => s.speaker)).size < 2) return null;

  // Falante de maior sobreposição; sem sobreposição fica null.
  const labels: (number | null)[] = words.map((w) => {
    let best: number | null = null;
    let bestOverlap = 0;
    for (const s of segments) {
      const overlap = Math.min(w.endMs, s.endMs) - Math.max(w.startMs, s.startMs);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = s.speaker;
      }
    }
    return best;
  });

  // Sem sobreposição (pausa, borda): herda da anterior; a primeira, da seguinte.
  const firstKnown = labels.find((l) => l !== null) ?? 0;
  let last = firstKnown;
  const filled = labels.map((l) => (last = l ?? last));

  let turns = group(words, filled);

  // Suaviza: A [1–2 palavras de B] A → tudo A.
  turns = turns.reduce<Turn[]>((out, turn, i) => {
    const prev = out[out.length - 1];
    const next = turns[i + 1];
    const island = turn.words.length <= MAX_ISLAND && prev && next && prev.speaker === next.speaker;
    if (island || (prev && prev.speaker === turn.speaker)) {
      prev.words.push(...turn.words);
    } else {
      out.push({ speaker: turn.speaker, words: [...turn.words] });
    }
    return out;
  }, []);

  if (new Set(turns.map((t) => t.speaker)).size < 2) return null;
  return renumber(turns);
}

function group(words: TranscriptWord[], labels: number[]): Turn[] {
  const turns: Turn[] = [];
  words.forEach((word, index) => {
    const speaker = labels[index];
    const prev = turns[turns.length - 1];
    if (prev && prev.speaker === speaker) prev.words.push({ word, index });
    else turns.push({ speaker, words: [{ word, index }] });
  });
  return turns;
}

/** Depois de suavizar, renumera pra "Pessoa 1" ser sempre quem fala primeiro. */
function renumber(turns: Turn[]): Turn[] {
  const ids = new Map<number, number>();
  return turns.map((t) => {
    if (!ids.has(t.speaker)) ids.set(t.speaker, ids.size);
    return { ...t, speaker: ids.get(t.speaker)! };
  });
}

/** "Pessoa 1: …", com linha em branco entre os turnos (exportar). */
export function turnsToText(turns: Turn[]) {
  return turns
    .map((t) => `${speakerLabel(t.speaker)}: ${t.words.map((w) => w.word.text).join(" ")}`)
    .join("\n\n");
}

export function speakerLabel(speaker: number) {
  return `Pessoa ${speaker + 1}`;
}
