// Intenções que a lists ensina ao Hubby. Montadas na hora: as listas são do
// usuário (podem ser criadas, renomeadas e apagadas), então nada de "Compras" fixo.
import type { AssistantIntent } from "@/features/hubby";
// Direto do arquivo (função pura), e não do index do hubby: o index puxa o
// hubby-store, que puxa o registro de intenções, que puxa esta lista (ciclo).
import {
  DIAS_SEMANA,
  resolveQuando,
  type Quando,
} from "@/features/hubby/intents/dates";
import { z } from "zod";
import { describeItem, formatWhen } from "./format";
import { deleteItem, getListsSnapshot, newId, saveItem } from "./lists-store";
import { ensureNotificationPermission, scheduleReminder } from "./reminders";
import { ITEM_TITLE_MAX, type ListItem, type UserList } from "./types";

/** Quantidade máxima que um campo int aceita vindo do modelo (limita a gramática). */
const INT_MAX = 999;

export type AddArgs = {
  listId: string;
  listName: string;
  itens: { title: string; values: ListItem["values"] }[];
};

/** Nome da lista do atalho (botão ← do deck); sem atalho, a primeira. */
export function shortcutListName() {
  const { lists, shortcutId } = getListsSnapshot();
  return (lists.find((l) => l.id === shortcutId) ?? lists[0])?.name ?? null;
}

// Campos que viram propriedades do item no schema. "titulo" é reservado.
function schemaFields(list: UserList) {
  return list.fields.filter((f) => f.name.trim() && f.name !== "titulo");
}

function itemSchema(list: UserList) {
  const shape: Record<string, z.ZodType> = { titulo: z.string() };
  for (const f of schemaFields(list)) {
    shape[f.name] =
      f.type === "int"
        ? z.int().min(1).max(INT_MAX).optional()
        : z.string().optional();
  }
  return z.object(shape);
}

function listVariant(list: UserList) {
  return z.object({
    lista: z.literal(list.name),
    itens: z.array(itemSchema(list)).min(1).max(10),
  });
}

/** Corta numa palavra até ITEM_TITLE_MAX e põe a primeira letra maiúscula. */
function cleanTitle(raw: string) {
  let title = raw.trim().replace(/\s+/g, " ");
  if (title.length > ITEM_TITLE_MAX) {
    const cut = title.slice(0, ITEM_TITLE_MAX + 1);
    const space = cut.lastIndexOf(" ");
    title = (
      space > 0 ? cut.slice(0, space) : cut.slice(0, ITEM_TITLE_MAX)
    ).trim();
  }
  return title.charAt(0).toLocaleUpperCase("pt-BR") + title.slice(1);
}

function lowerFirst(s: string) {
  return s.charAt(0).toLocaleLowerCase("pt-BR") + s.slice(1);
}

/** "a", "a e b", "a, b e c". */
function joinPt(parts: string[]) {
  return parts.length <= 1
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
}

function describeList(list: UserList) {
  const fields = schemaFields(list).map(
    (f) => `${f.name} (${f.type === "int" ? "número" : "texto"})`,
  );
  return fields.length
    ? `"${list.name}" (campos: ${fields.join(", ")})`
    : `"${list.name}"`;
}

function examples(lists: UserList[], shortcut: string) {
  const out: AssistantIntent["examples"] = [];
  const withInt = lists.find((l) =>
    schemaFields(l).some((f) => f.type === "int"),
  );
  if (withInt) {
    const field = schemaFields(withInt).find((f) => f.type === "int")!;
    out.push({
      pedido: `coloca 2 pacotes de café na lista ${withInt.name.toLowerCase()}`,
      args: {
        lista: withInt.name,
        itens: [{ titulo: "Café", [field.name]: 2 }],
      },
    });
  }
  out.push({
    pedido: "anota pão e queijo",
    args: { lista: shortcut, itens: [{ titulo: "Pão" }, { titulo: "Queijo" }] },
  });
  // Pedido misto: faz a parte que sabe e marca o resto (Proposta 13).
  out.push({
    pedido: "coloca arroz e toca uma música",
    args: { lista: shortcut, itens: [{ titulo: "Arroz" }] },
    outroPedido: true,
  });
  const other = lists.find((l) => l !== withInt && l.name !== shortcut);
  if (other) {
    out.push({
      pedido: `coloca ligar pro banco em ${other.name.toLowerCase()}`,
      args: { lista: other.name, itens: [{ titulo: "Ligar pro banco" }] },
    });
  }
  return out;
}

function addIntent(
  lists: UserList[],
  shortcut: string,
): AssistantIntent<AddArgs> {
  const variants = lists.map(listVariant);
  const argsSchema = variants.length === 1 ? variants[0] : z.union(variants);
  const { $schema: _ignored, ...schema } = z.toJSONSchema(argsSchema) as Record<
    string,
    unknown
  >;

  return {
    name: "lists.add",
    ajuda: `colocar coisas nas suas listas (${lists.map((l) => l.name).join(", ")})`,
    description:
      `Adiciona um ou mais itens numa lista. Listas: ${lists.map(describeList).join(", ")}. ` +
      `Se o pedido não diz a lista, use "${shortcut}". "<lista>: <item>" também é adicionar. Título curto, sem a quantidade. ` +
      `Pedido com "me lembra" ou horário é lists.remind.`,
    examples: examples(lists, shortcut),
    schema,

    parse(args) {
      const parsed = argsSchema.parse(args) as {
        lista: string;
        itens: Record<string, unknown>[];
      };
      const list = getListsSnapshot().lists.find(
        (l) => l.name === parsed.lista,
      );
      if (!list) throw new Error(`Não achei a lista ${parsed.lista}.`);
      const itens = parsed.itens
        .map((raw) => {
          const values: ListItem["values"] = {};
          for (const f of schemaFields(list)) {
            const v = raw[f.name];
            if (f.type === "int" && typeof v === "number") values[f.id] = v;
            if (f.type === "string" && typeof v === "string" && v.trim())
              values[f.id] = v.trim();
          }
          return { title: cleanTitle(String(raw.titulo ?? "")), values };
        })
        .filter((i) => i.title);
      if (!itens.length) throw new Error("Nenhum item no pedido.");
      return { listId: list.id, listName: list.name, itens };
    },

    async run({ listId, listName, itens }) {
      if (!getListsSnapshot().lists.some((l) => l.id === listId)) {
        throw new Error(`A lista ${listName} não existe mais.`);
      }
      const created = itens.map((i) => ({
        id: newId(),
        title: i.title,
        values: i.values,
        done: false,
      }));
      // saveItem põe no topo: de trás pra frente, a ordem fica a do pedido.
      [...created].reverse().forEach((item) => saveItem(listId, item));
      const desfazer: UndoData = { listId, itemIds: created.map((i) => i.id) };
      return {
        resumo: `Coloquei ${joinPt(itens.map((i) => lowerFirst(i.title)))} em ${listName}`,
        link: `/lists/${listId}`,
        desfazer,
      };
    },

    desfazer(dados) {
      const { listId, itemIds } = dados as UndoData;
      itemIds.forEach((id) => deleteItem(listId, id));
    },
  };
}

type UndoData = { listId: string; itemIds: string[] };

// ── Lembretes ────────────────────────────────────────────

/**
 * Lista padrão dos lembretes: a primeira sem campos (tarefas soltas, como a
 * Tarefas que vem pronta). Sem nenhuma assim, a do atalho.
 */
function remindListName(lists: UserList[], shortcut: string) {
  return lists.find((l) => schemaFields(l).length === 0)?.name ?? shortcut;
}

/** Partes da data (formato de dates.ts). O modelo não calcula datas. */
const quandoSchema = z.object({
  dia: z
    .union([
      z.object({ tipo: z.enum(["hoje", "amanha", "depois_de_amanha"]) }),
      z.object({
        tipo: z.literal("dia_da_semana"),
        valor: z.enum(DIAS_SEMANA),
      }),
      z.object({
        tipo: z.literal("data"),
        dia: z.int().min(1).max(31),
        mes: z.int().min(1).max(12).optional(),
      }),
      z.object({
        tipo: z.literal("daqui_a"),
        quantidade: z.int().min(1).max(INT_MAX),
        unidade: z.enum(["minutos", "horas", "dias"]),
      }),
    ])
    .optional(),
  hora: z
    .object({ h: z.int().min(0).max(23), m: z.int().min(0).max(59).optional() })
    .optional(),
});

export type RemindArgs = {
  listId: string;
  listName: string;
  title: string;
  at: number;
};

function remindIntent(
  lists: UserList[],
  shortcut: string,
): AssistantIntent<RemindArgs> {
  const defaultList = remindListName(lists, shortcut);
  const names = lists.map((l) => l.name) as [string, ...string[]];
  const argsSchema = z.object({
    lista: z.enum(names),
    titulo: z.string(),
    quando: quandoSchema,
  });
  const { $schema: _ignored, ...schema } = z.toJSONSchema(argsSchema) as Record<
    string,
    unknown
  >;

  return {
    name: "lists.remind",
    ajuda: "criar lembretes que avisam na hora",
    description:
      `Cria um lembrete: um item numa lista e um aviso no horário pedido ("me lembra", "me avisa", "lembrete"). ` +
      `Se o pedido não diz a lista, use "${defaultList}". O título é o que lembrar, sem a data. ` +
      `"quando" vai em partes, sem calcular a data: dia (hoje, amanha, depois_de_amanha, dia_da_semana, data, daqui_a) ` +
      `e hora em 24h ("8 da noite" = 20). Sem hora, deixe sem "hora".`,
    examples: [
      {
        pedido: "me lembra de comprar pão amanhã às 7",
        args: {
          lista: defaultList,
          titulo: "Comprar pão",
          quando: { dia: { tipo: "amanha" }, hora: { h: 7 } },
        },
      },
      {
        pedido: "sexta às 8 da noite me avisa de pagar a internet",
        args: {
          lista: defaultList,
          titulo: "Pagar a internet",
          quando: {
            dia: { tipo: "dia_da_semana", valor: "sexta" },
            hora: { h: 20 },
          },
        },
      },
      {
        pedido: "daqui a 2 horas me lembra de ligar pra mãe",
        args: {
          lista: defaultList,
          titulo: "Ligar pra mãe",
          quando: { dia: { tipo: "daqui_a", quantidade: 2, unidade: "horas" } },
        },
      },
      {
        pedido: "me lembra de renovar o seguro dia 15",
        args: {
          lista: defaultList,
          titulo: "Renovar o seguro",
          quando: { dia: { tipo: "data", dia: 15 } },
        },
      },
    ],
    schema,

    parse(args) {
      const parsed = argsSchema.parse(args);
      const list = getListsSnapshot().lists.find(
        (l) => l.name === parsed.lista,
      );
      if (!list) throw new Error(`Não achei a lista ${parsed.lista}.`);
      const title = cleanTitle(parsed.titulo);
      if (!title) throw new Error("Faltou o que lembrar.");
      const at = resolveQuando(parsed.quando as Quando);
      if (!at) throw new Error("Não entendi quando.");
      if (at.getTime() <= Date.now())
        throw new Error("Esse horário já passou.");
      return { listId: list.id, listName: list.name, title, at: at.getTime() };
    },

    async run({ listId, listName, title, at }) {
      if (!getListsSnapshot().lists.some((l) => l.id === listId)) {
        throw new Error(`A lista ${listName} não existe mais.`);
      }
      if (!(await ensureNotificationPermission())) {
        throw new Error("As notificações do hub estão desligadas nos Ajustes.");
      }
      const item: ListItem = {
        id: newId(),
        title,
        values: {},
        done: false,
        remindAt: at,
      };
      // Agenda antes de salvar: se o agendamento falhar, o item não fica sem aviso.
      await scheduleReminder({ itemId: item.id, title, listName, listId, at });
      saveItem(listId, item);
      const desfazer: UndoData = { listId, itemIds: [item.id] };
      return {
        resumo: `Vou te lembrar de ${lowerFirst(title)} ${formatWhen(at)}`,
        link: `/lists/${listId}`,
        desfazer,
      };
    },

    // Apagar o item cancela a notificação (lists-store).
    desfazer(dados) {
      const { listId, itemIds } = dados as UndoData;
      itemIds.forEach((id) => deleteItem(listId, id));
    },
  };
}

// ── Ler uma lista ────────────────────────────────────────

/** Quantos itens a resposta mostra (o painel rola, mas não precisa da lista toda). */
const READ_MAX = 30;

export type ReadArgs = { listId: string; listName: string };

function readIntent(
  lists: UserList[],
  shortcut: string,
): AssistantIntent<ReadArgs> {
  const names = lists.map((l) => l.name) as [string, ...string[]];
  const argsSchema = z.object({ lista: z.enum(names) });
  const { $schema: _ignored, ...schema } = z.toJSONSchema(argsSchema) as Record<
    string,
    unknown
  >;
  const other = lists.find((l) => l.name !== shortcut);

  return {
    name: "lists.read",
    ajuda: "dizer o que tem nas suas listas",
    description:
      `Pergunta sobre o que tem numa lista ("o que tem…", "quais…", "o que falta…"). Não muda nada. ` +
      `Se o pedido não diz a lista, use "${shortcut}".`,
    examples: [
      {
        pedido: `o que tem na lista de ${shortcut.toLowerCase()}?`,
        args: { lista: shortcut },
      },
      ...(other
        ? [{ pedido: `quais são minhas ${other.name.toLowerCase()}?`, args: { lista: other.name } }]
        : []),
    ],
    schema,

    parse(args) {
      const { lista } = argsSchema.parse(args);
      const list = getListsSnapshot().lists.find((l) => l.name === lista);
      if (!list) throw new Error(`Não achei a lista ${lista}.`);
      return { listId: list.id, listName: list.name };
    },

    async run({ listId, listName }) {
      const list = getListsSnapshot().lists.find((l) => l.id === listId);
      if (!list) throw new Error(`A lista ${listName} não existe mais.`);
      const link = `/lists/${listId}`;
      const pending = list.items.filter((i) => !i.done);
      const done = list.items.length - pending.length;
      const feitos = done ? ` (${done} já ${done === 1 ? "feito" : "feitos"})` : "";
      if (!pending.length) {
        return { resumo: `${listName} está vazia${feitos}`, link };
      }
      const texto =
        pending.length === 1
          ? `1 item em ${listName}${feitos}:`
          : `${pending.length} itens em ${listName}${feitos}:`;
      return {
        resumo: texto.replace(/:$/, ""),
        link,
        resposta: {
          texto,
          resultados: pending.slice(0, READ_MAX).map((item) => {
            const { title, detail } = describeItem(list, item);
            return { titulo: title, detalhe: detail || undefined, link };
          }),
        },
      };
    },
  };
}

/** Intenções da lists, com as listas de agora. Sem listas, nenhuma. */
export function listsIntents(): AssistantIntent[] {
  const { lists } = getListsSnapshot();
  const shortcut = shortcutListName();
  if (!lists.length || !shortcut) return [];
  return [
    addIntent(lists, shortcut),
    remindIntent(lists, shortcut),
    readIntent(lists, shortcut),
  ];
}

/** Listas pro "abre a lista X" do Hubby: nome e rota. */
export function listDestinations() {
  return getListsSnapshot().lists.map((l) => ({
    nome: l.name,
    link: `/lists/${l.id}`,
  }));
}

/** Lista padrão dos lembretes agora (frases de teste). */
export function defaultRemindListName() {
  const shortcut = shortcutListName();
  return shortcut ? remindListName(getListsSnapshot().lists, shortcut) : null;
}
