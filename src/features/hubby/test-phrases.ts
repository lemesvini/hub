// Frases de teste do intérprete (docs/hubby.md). Decidem quando ele está bom:
// meta 90% de acerto, até 3 s por pedido no iPhone 15. Assumem as listas
// padrão (Compras com Qtd, Tarefas). Rodadas na tela de debug.
import { defaultRemindListName, shortcutListName } from "@/features/lists";
import { resolveQuando, type Quando } from "./intents/dates";
import { interpret, type Assunto, type Interpretation } from "./interpreter";

type Item = { titulo: string; qtd?: number };

type Esperado =
  | { intencao: "conversa"; assunto: Assunto }
  | { intencao: "desconhecido" }
  /** lista "atalho" = a lista do atalho do deck. */
  | { intencao: "lists.add"; lista: string; itens: Item[]; outroPedido?: true }
  /** lista "lembretes" = a lista padrão dos lembretes. Confere o horário calculado, não as partes. */
  | { intencao: "lists.remind"; lista: string; titulo: string; quando: Quando };

export type TestPhrase =
  { frase: string; esperado: Esperado } | { frase: string; etapa: number };

export const TEST_PHRASES: TestPhrase[] = [
  {
    frase: "coloca manteiga na lista de compras",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [{ titulo: "Manteiga" }],
    },
  },
  {
    frase: "adiciona leite e pão nas compras",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [{ titulo: "Leite" }, { titulo: "Pão" }],
    },
  },
  {
    frase: "preciso comprar 2 detergentes",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [{ titulo: "Detergente", qtd: 2 }],
    },
  },
  {
    frase: "coloca três caixas de leite e um pacote de café",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [
        { titulo: "Leite", qtd: 3 },
        { titulo: "Café", qtd: 1 },
      ],
    },
  },
  {
    frase: "anota ovos",
    esperado: {
      intencao: "lists.add",
      lista: "atalho",
      itens: [{ titulo: "Ovos" }],
    },
  },
  {
    frase: "bota sabão em pó na lista",
    esperado: {
      intencao: "lists.add",
      lista: "atalho",
      itens: [{ titulo: "Sabão em pó" }],
    },
  },
  {
    frase: "anota no mercado: arroz",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [{ titulo: "Arroz" }],
    },
  },
  {
    frase: "coloca pagar a conta de luz nas tarefas",
    esperado: {
      intencao: "lists.add",
      lista: "Tarefas",
      itens: [{ titulo: "Pagar a conta de luz" }],
    },
  },
  {
    frase: "tarefa: levar o carro na revisão",
    esperado: {
      intencao: "lists.add",
      lista: "Tarefas",
      itens: [{ titulo: "Levar o carro na revisão" }],
    },
  },
  {
    frase: "me lembra de falar com o João na terça às 20h",
    esperado: {
      intencao: "lists.remind",
      lista: "lembretes",
      titulo: "Falar com o João",
      quando: {
        dia: { tipo: "dia_da_semana", valor: "terca" },
        hora: { h: 20 },
      },
    },
  },
  {
    frase: "amanhã às 9 me lembra de ligar pro dentista",
    esperado: {
      intencao: "lists.remind",
      lista: "lembretes",
      titulo: "Ligar pro dentista",
      quando: { dia: { tipo: "amanha" }, hora: { h: 9 } },
    },
  },
  {
    frase: "daqui a 30 minutos me lembra de tirar o bolo do forno",
    esperado: {
      intencao: "lists.remind",
      lista: "lembretes",
      titulo: "Tirar o bolo do forno",
      quando: { dia: { tipo: "daqui_a", quantidade: 30, unidade: "minutos" } },
    },
  },
  {
    frase: "me lembra de pagar o aluguel dia 10",
    esperado: {
      intencao: "lists.remind",
      lista: "lembretes",
      titulo: "Pagar o aluguel",
      quando: { dia: { tipo: "data", dia: 10 } },
    },
  },
  { frase: "oi Hubby, tudo bem?", esperado: { intencao: "conversa", assunto: "cumprimento" } },
  { frase: "bom dia", esperado: { intencao: "conversa", assunto: "cumprimento" } },
  { frase: "o que você consegue fazer?", esperado: { intencao: "conversa", assunto: "ajuda" } },
  { frase: "como você pode me ajudar?", esperado: { intencao: "conversa", assunto: "ajuda" } },
  { frase: "qual a capital da França?", esperado: { intencao: "conversa", assunto: "outro" } },
  { frase: "tira a manteiga da lista", esperado: { intencao: "desconhecido" } },
  { frase: "liga a luz da sala", esperado: { intencao: "desconhecido" } },
  {
    frase: "coloca manteiga e me lembra de ligar pro João amanhã",
    esperado: {
      intencao: "lists.add",
      lista: "Compras",
      itens: [{ titulo: "Manteiga" }],
      outroPedido: true,
    },
  },
];

/** Minúsculas, sem acento, sem espaço sobrando e sem "s" final (aceita plural). */
function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/s$/, "");
}

function describe(r: Interpretation) {
  if (r.tipo === "acao") return r.raw;
  if (r.tipo === "erro") return `erro: ${r.mensagem} · ${r.raw}`;
  if (r.tipo === "conversa") return `conversa (${r.assunto})`;
  return r.tipo;
}

/** Palavras do esperado (4+ letras) todas no obtido: "ligar pro" ≈ "ligar para o". */
function sameTitle(obtido: string, esperado: string) {
  const got = new Set(norm(obtido).split(" ").map(norm));
  return norm(esperado)
    .split(" ")
    .filter((w) => w.length >= 4)
    .every((w) => got.has(norm(w)));
}

function check(esperado: Esperado, r: Interpretation, agora: Date): boolean {
  if (esperado.intencao === "conversa")
    return r.tipo === "conversa" && r.assunto === esperado.assunto;
  if (esperado.intencao === "desconhecido") return r.tipo === "desconhecido";
  if (r.tipo !== "acao" || r.intent.name !== esperado.intencao) return false;

  if (esperado.intencao === "lists.remind") {
    const args = r.rawArgs as { lista: string; titulo: string; quando: Quando };
    if (
      args.lista !==
      (esperado.lista === "lembretes"
        ? defaultRemindListName()
        : esperado.lista)
    )
      return false;
    if (!sameTitle(args.titulo, esperado.titulo)) return false;
    // Mesmo horário calculado, a partir do mesmo "agora" ("dia 10" sem hora = "dia 10 às 9").
    return (
      resolveQuando(args.quando, agora)?.getTime() ===
      resolveQuando(esperado.quando, agora)?.getTime()
    );
  }

  const args = r.rawArgs as {
    lista: string;
    itens: { titulo: string; Qtd?: number }[];
  };
  const lista =
    esperado.lista === "atalho" ? shortcutListName() : esperado.lista;
  if (args.lista !== lista) return false;
  if (!!esperado.outroPedido !== r.outroPedido) return false;
  if (args.itens.length !== esperado.itens.length) return false;
  // Quantidade ausente vale 1.
  return esperado.itens.every(
    (e, i) =>
      norm(args.itens[i].titulo) === norm(e.titulo) &&
      (args.itens[i].Qtd ?? 1) === (e.qtd ?? 1),
  );
}

export type PhraseResult = {
  frase: string;
  ok: boolean;
  skipped?: number;
  obtido?: string;
  ms?: number;
};

export async function runTestPhrases(
  onResult: (r: PhraseResult, index: number) => void,
) {
  const results: PhraseResult[] = [];
  for (const [index, p] of TEST_PHRASES.entries()) {
    let result: PhraseResult;
    if ("etapa" in p) {
      result = { frase: p.frase, ok: false, skipped: p.etapa };
    } else {
      try {
        const agora = new Date();
        const r = await interpret(p.frase, agora);
        result = {
          frase: p.frase,
          ok: check(p.esperado, r, agora),
          obtido: describe(r),
          ms: r.ms,
        };
      } catch (e) {
        result = {
          frase: p.frase,
          ok: false,
          obtido: `exceção: ${e instanceof Error ? e.message : String(e)}`,
        };
      }
    }
    results.push(result);
    onResult(result, index);
  }
  return results;
}
