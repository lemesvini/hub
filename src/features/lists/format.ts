import type { ListItem, UserList } from "./types";

/** Título do item e os parâmetros preenchidos ("Qtd 2 · …"). */
export function describeItem(list: UserList, item: ListItem) {
  const filled = list.fields.filter((f) => item.values[f.id] != null && item.values[f.id] !== "");
  // Itens de antes do título: o primeiro parâmetro preenchido faz o papel.
  if (!item.title) {
    const [first, ...rest] = filled;
    return {
      title: first ? String(item.values[first.id]) : "—",
      detail: rest.map((f) => `${f.name} ${item.values[f.id]}`).join(" · "),
    };
  }
  return { title: item.title, detail: filled.map((f) => `${f.name} ${item.values[f.id]}`).join(" · ") };
}

export function pendingCount(list: UserList) {
  return list.items.filter((i) => !i.done).length;
}
