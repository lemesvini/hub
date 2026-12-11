// Intenção que os voice memos ensinam ao Hubby: achar em qual memo um assunto
// foi falado. Busca por palavra (sem acento, sem maiúscula) na transcrição.
import type { AnswerResult, AssistantIntent } from "@/features/hubby";
import { z } from "zod";
import { formatDate, formatDuration } from "./format";
import { searchableMemos } from "./storage/db";
import type { TranscriptWord } from "./types";

/** Quantos memos a resposta mostra. */
const SEARCH_MAX = 5;
/** Letras de cada lado do trecho mostrado. */
const SNIPPET_SIDE = 50;

export type SearchArgs = { termos: string[] };

/** Minúsculas e sem acento. Mantém o tamanho do texto (índices batem com o original). */
function fold(s: string) {
  return Array.from(s, (ch) => {
    const f = ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    return f.length === ch.length ? f : ch;
  }).join("");
}

/** "orçamentos" → "orcamento": acha singular e plural. */
function stem(termo: string) {
  const t = fold(termo.trim());
  return t.length > 4 ? t.replace(/(es|s)$/, "") : t;
}

/** "…a gente fechou o orçamento do projeto ontem…" em volta da posição. */
function snippet(text: string, at: number, len: number) {
  let start = Math.max(0, at - SNIPPET_SIDE);
  let end = Math.min(text.length, at + len + SNIPPET_SIDE);
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  if (end < text.length) end = text.lastIndexOf(" ", end) > at + len ? text.lastIndexOf(" ", end) : end;
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

/** Segundo da primeira palavra que bate com algum termo (pra abrir o memo ali). */
function firstWordAt(words: TranscriptWord[], stems: string[]) {
  const w = words.find((w) => stems.some((s) => fold(w.text).includes(s)));
  return w ? Math.floor(w.startMs / 1000) : null;
}

function searchIntent(): AssistantIntent<SearchArgs> {
  const argsSchema = z.object({ termos: z.array(z.string()).min(1).max(4) });
  const { $schema: _ignored, ...schema } = z.toJSONSchema(argsSchema) as Record<string, unknown>;

  return {
    name: "memos.search",
    ajuda: "achar em qual memo ou reunião você falou de um assunto",
    description:
      'Pergunta sobre o que foi falado nos voice memos (reuniões, gravações, "onde eu falei…"). ' +
      "termos: 1 a 4 palavras-chave do assunto, sem palavras comuns.",
    examples: [
      { pedido: "qual reunião eu falei sobre o orçamento?", args: { termos: ["orçamento"] } },
      { pedido: "em que memo eu falei do João e do contrato?", args: { termos: ["João", "contrato"] } },
    ],
    schema,

    parse(args) {
      const termos = argsSchema
        .parse(args)
        .termos.map((t) => t.trim())
        .filter((t) => stem(t).length >= 2);
      if (!termos.length) throw new Error("Faltou o assunto.");
      return { termos };
    },

    async run({ termos }) {
      const stems = termos.map(stem);
      const found: (AnswerResult & { score: number; hits: number; at: number })[] = [];
      for (const memo of await searchableMemos()) {
        const text = fold(memo.transcript);
        let score = 0;
        let hits = 0;
        let first = -1;
        let firstLen = 0;
        for (const s of stems) {
          let i = text.indexOf(s);
          if (i < 0) continue;
          score++;
          if (first < 0 || i < first) {
            first = i;
            firstLen = s.length;
          }
          while (i >= 0) {
            hits++;
            i = text.indexOf(s, i + s.length);
          }
        }
        if (!score) continue;
        const t = firstWordAt(memo.words, stems);
        found.push({
          titulo: `${formatDate(memo.createdAt)} · ${formatDuration(memo.durationMs)}`,
          detalhe: snippet(memo.transcript, first, firstLen),
          link: `/voice-memos/${memo.id}${t != null ? `?t=${t}` : ""}`,
          score,
          hits,
          at: memo.createdAt,
        });
      }

      const assunto = termos.join(" e ");
      if (!found.length) return { resumo: `Não achei ${assunto} nos seus memos` };
      found.sort((a, b) => b.score - a.score || b.hits - a.hits || b.at - a.at);
      const top = found.slice(0, SEARCH_MAX);
      const texto =
        found.length === 1
          ? `Achei ${assunto} em 1 memo:`
          : `Achei ${assunto} em ${found.length} memos${found.length > SEARCH_MAX ? ` (os ${SEARCH_MAX} melhores)` : ""}:`;
      return {
        resumo: texto.replace(/:$/, ""),
        link: top[0].link,
        resposta: {
          texto,
          resultados: top.map(({ titulo, detalhe, link }) => ({ titulo, detalhe, link })),
        },
      };
    },
  };
}

export function memosIntents(): AssistantIntent[] {
  return [searchIntent()];
}
