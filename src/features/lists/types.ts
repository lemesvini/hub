import type { SFSymbol } from "expo-symbols";

/** Tipo de um parâmetro da lista: texto livre ou número inteiro. */
export type FieldType = "string" | "int";

export type ListField = { id: string; name: string; type: FieldType };

/** Limite do título de um item. */
export const ITEM_TITLE_MAX = 30;

export type ListItem = {
  id: string;
  /** Título do registro (até ITEM_TITLE_MAX). Itens antigos podem não ter. */
  title?: string;
  /** Valor de cada parâmetro, pelo id do campo. Campo vazio fica de fora. */
  values: Record<string, string | number>;
  done: boolean;
  /** Lembrete (ms desde 1970): notificação local agendada com o id do item (Proposta 9). */
  remindAt?: number;
};

export type UserList = {
  id: string;
  name: string;
  icon: SFSymbol;
  fields: ListField[];
  items: ListItem[];
};
