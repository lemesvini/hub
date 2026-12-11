import type { NativeCompletionResultTimings } from "llama.rn";
import { ZodError } from "zod";
import { getIntents } from "./intents/registry";
import type { AssistantIntent } from "./intents/types";
import { answerText, complete } from "./model/llm";

// O modelo decide, o app executa: aqui o pedido vira { intencao, args },
// validado pela intenção. Nada é executado aqui.

export const CONVERSA = "conversa";
export const DESCONHECIDO = "desconhecido";

/** O que a conversa é: oi, "o que você faz?" ou outro papo. */
export const ASSUNTOS = ["cumprimento", "ajuda", "outro"] as const;
export type Assunto = (typeof ASSUNTOS)[number];

type Meta = {
  ms: number;
  raw: string;
  timings?: NativeCompletionResultTimings;
};

export type Interpretation =
  | ({
      tipo: "acao";
      intent: AssistantIntent;
      args: unknown;
      rawArgs: unknown;
      outroPedido: boolean;
    } & Meta)
  | ({ tipo: "conversa"; assunto: Assunto } & Meta)
  | ({ tipo: "desconhecido" } & Meta)
  /** `paraUsuario`: erro da própria intenção, já escrito pra pessoa ("Esse horário já passou."). */
  | ({ tipo: "erro"; mensagem: string; paraUsuario?: string } & Meta);

// O system prompt só muda quando as intenções mudam (ex.: lista nova). Assim o
// llama.rn reaproveita o prefixo já processado e o pedido não paga o prefill todo.
function systemPrompt(intents: AssistantIntent[]) {
  const blocks = intents.map((i) => {
    const examples = i.examples
      .map(
        (e) =>
          `  "${e.pedido}" → ${JSON.stringify({ intencao: i.name, args: e.args, ...(e.outroPedido ? { outro_pedido: true } : {}) })}`,
      )
      .join("\n");
    return `- ${i.name}: ${i.description}\n  Exemplos:\n${examples}`;
  });
  return [
    "Você é o Hubby, o assistente do app hub. Você lê um pedido em português e responde só com um JSON que diz o que fazer.",
    "",
    "Intenções:",
    ...blocks,
    `- ${CONVERSA}: cumprimentos, perguntas e papo. Diga o assunto:`,
    `  "oi", "bom dia", "e aí, tudo bem?" → {"intencao":"${CONVERSA}","assunto":"cumprimento"}`,
    `  "o que você faz?", "me ajuda", "quais seus comandos?" → {"intencao":"${CONVERSA}","assunto":"ajuda"}`,
    `  "quem ganhou o jogo?", "conta uma piada" → {"intencao":"${CONVERSA}","assunto":"outro"}`,
    `- ${DESCONHECIDO}: pedidos de ação que nenhuma intenção acima faz (ex.: "liga a luz", "tira o leite da lista"). Responda só {"intencao":"${DESCONHECIDO}"}.`,
    "",
    "Regras:",
    "- Use só as listas que aparecem acima. Nunca invente lista.",
    '- Se o pedido tiver duas ações, responda só a primeira que você sabe fazer e coloque "outro_pedido": true. Nunca troque uma ação por conversa.',
    '- Pedido com "me lembra", "me avisa" ou "lembrete" nunca é conversa.',
    "- Pergunta sobre o que tem nas listas, o que foi falado nos memos ou pedido pra abrir algo do app nunca é conversa.",
  ].join("\n");
}

/**
 * Processa o system prompt antes do primeiro pedido (o llama.rn guarda o
 * prefixo). Chamar logo depois de carregar, enquanto a pessoa ainda fala.
 */
export async function warmup() {
  const started = Date.now();
  await complete({
    messages: [
      { role: "system", content: systemPrompt(getIntents()) },
      { role: "user", content: "oi" },
    ],
    maxTokens: 1,
  });
  console.log("[hubby] warmup", Date.now() - started, "ms");
}

function responseSchema(intents: AssistantIntent[], semConversa = false) {
  const only = (name: string) => ({
    type: "object",
    properties: { intencao: { const: name } },
    required: ["intencao"],
    additionalProperties: false,
  });
  return {
    anyOf: [
      ...intents.map((i) => ({
        type: "object",
        properties: {
          intencao: { const: i.name },
          args: i.schema,
          outro_pedido: { type: "boolean" },
        },
        required: ["intencao", "args"],
        additionalProperties: false,
      })),
      ...(semConversa
        ? []
        : [
            {
              type: "object",
              properties: {
                intencao: { const: CONVERSA },
                assunto: { enum: ASSUNTOS },
              },
              required: ["intencao", "assunto"],
              additionalProperties: false,
            },
          ]),
      only(DESCONHECIDO),
    ],
  };
}

const DIAS_NOME = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

/** "Agora: segunda-feira, 07/12/2026, 15:04 (America/Sao_Paulo)." Vai no pedido, não no system. */
function nowLine(agora: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `Agora: ${DIAS_NOME[agora.getDay()]}, ${p(agora.getDate())}/${p(agora.getMonth() + 1)}/${agora.getFullYear()}, ${p(agora.getHours())}:${p(agora.getMinutes())} (${tz}).`;
}

/**
 * Pedido com cara de ação ("me lembra…", "anota…", "tarefa: …"). Se o modelo
 * disser que é conversa, perguntamos de novo sem essa opção. Só esses casos
 * pagam a segunda chamada.
 */
function looksLikeAction(texto: string) {
  const t = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return (
    /\b(me lembr|lembrete|me avis|anot|coloc|adicion|bot[ae] |abr[ae]|abrir|o que tem|reuniao|memo|falei)/.test(t) ||
    // "<lista>: <item>"
    /^\s*[a-z ]{2,30}:\s*\S/.test(t)
  );
}

function isConversa(raw: string) {
  try {
    return (JSON.parse(raw) as { intencao?: unknown }).intencao === CONVERSA;
  } catch {
    return false;
  }
}

export async function interpret(
  texto: string,
  agora = new Date(),
): Promise<Interpretation> {
  const intents = getIntents();
  const started = Date.now();
  const ask = (semConversa: boolean) =>
    complete({
      messages: [
        { role: "system", content: systemPrompt(intents) },
        { role: "user", content: `${nowLine(agora)}\nPedido: ${texto.trim()}` },
      ],
      schema: responseSchema(intents, semConversa),
      temperature: 0.2,
      maxTokens: 200,
    });
  let result = await ask(false);
  if (looksLikeAction(texto) && isConversa(answerText(result))) {
    console.log("[hubby] conversa num pedido de ação; perguntando de novo");
    result = await ask(true);
  }
  const raw = answerText(result);
  const meta: Meta = { ms: Date.now() - started, raw, timings: result.timings };

  let out: {
    intencao?: unknown;
    args?: unknown;
    outro_pedido?: unknown;
    assunto?: unknown;
  };
  try {
    out = JSON.parse(raw);
  } catch {
    return { tipo: "erro", mensagem: "Resposta não é JSON.", ...meta };
  }

  if (out.intencao === CONVERSA) {
    const assunto = ASSUNTOS.find((a) => a === out.assunto) ?? "outro";
    return { tipo: "conversa", assunto, ...meta };
  }
  if (out.intencao === DESCONHECIDO) return { tipo: "desconhecido", ...meta };

  const intent = intents.find((i) => i.name === out.intencao);
  if (!intent)
    return {
      tipo: "erro",
      mensagem: `Intenção desconhecida: ${String(out.intencao)}`,
      ...meta,
    };
  try {
    const args = intent.parse(out.args);
    return {
      tipo: "acao",
      intent,
      args,
      rawArgs: out.args,
      outroPedido: out.outro_pedido === true,
      ...meta,
    };
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    // Erro de schema (zod) é técnico; o resto vem do parse da intenção, pra pessoa ler.
    return {
      tipo: "erro",
      mensagem,
      paraUsuario: e instanceof ZodError ? undefined : mensagem,
      ...meta,
    };
  }
}
