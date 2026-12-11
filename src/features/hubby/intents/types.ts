// Registro de intenções (desenho nosso). Cada feature monta as dela na hora
// (as listas mudam) e o Hubby só junta, em registry.ts.

export type IntentResult = {
  /** Confirmação de template ("Coloquei manteiga em Compras"). */
  resumo: string;
  /** Rota pra abrir ao tocar na atividade (ex.: "/lists/abc"). */
  link?: string;
  /**
   * Dados pra desfazer depois, passados pro `desfazer` da intenção. Precisam
   * ser JSON: ficam guardados na atividade, e desfazer funciona mesmo depois
   * de reabrir o app.
   */
  desfazer?: unknown;
  /**
   * Resposta de pergunta ("o que tem em Compras?"): abre o painel grande com
   * o texto e cada resultado tocável, levando pra página onde ele foi achado.
   */
  resposta?: { texto: string; resultados: AnswerResult[] };
  /**
   * Abre algo que toma o lugar do deck (ex.: um jogo): o Hubby fecha e isso
   * roda depois. Não fica guardado na atividade.
   */
  depois?: () => void;
};

/** Um resultado da resposta. `link` é uma rota ("/lists/abc"). */
export type AnswerResult = { titulo: string; detalhe?: string; link: string };

/** Pedido de exemplo e os `args` que o modelo deveria devolver. Vai no prompt. */
export type IntentExample = { pedido: string; args: unknown; outroPedido?: boolean };

export type AssistantIntent<Args = unknown> = {
  /** "lists.add" — feature + verbo. */
  name: string;
  /** O modelo lê isso pra escolher. Curto e em português. */
  description: string;
  /** Pra pessoa, quando ela pergunta o que o Hubby faz: "criar lembretes". */
  ajuda?: string;
  /** 1–3 exemplos (pedido → args) que vão no prompt. */
  examples: IntentExample[];
  /** JSON Schema dos args (vira gramática no llama.rn). */
  schema: object;
  // Sintaxe de método (não de propriedade) de propósito: deixa um
  // AssistantIntent<Args> entrar numa lista de AssistantIntent.
  /** Valida os args que vieram do modelo; joga erro se não servirem. */
  parse(args: unknown): Args;
  run(args: Args): Promise<IntentResult>;
  /** Desfaz uma execução, com os dados que o `run` devolveu em `desfazer`. */
  desfazer?(dados: unknown): void | Promise<void>;
};
