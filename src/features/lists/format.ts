import type { ListItem, UserList } from "./types";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** "hoje às 20:00", "amanhã às 09:00", "ter, 15/12 às 20:00". */
export function formatWhen(at: number, now = new Date()) {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  const hora = `${p(d.getHours())}:${p(d.getMinutes())}`;
  const dayStart = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(d) - dayStart(now)) / 86_400_000);
  if (days === 0) return `hoje às ${hora}`;
  if (days === 1) return `amanhã às ${hora}`;
  return `${DIAS[d.getDay()]}, ${p(d.getDate())}/${p(d.getMonth() + 1)} às ${hora}`;
}

/** Título do item e o detalhe: parâmetros preenchidos ("Qtd 2 · …") e o lembrete. */
export function describeItem(list: UserList, item: ListItem) {
  const filled = list.fields.filter(
    (f) => item.values[f.id] != null && item.values[f.id] !== "",
  );
  // Itens de antes do título: o primeiro parâmetro preenchido faz o papel.
  const [first, ...rest] = filled;
  const shown = item.title ? filled : rest;
  const parts = shown.map((f) => `${f.name} ${item.values[f.id]}`);
  if (item.remindAt && !item.done && item.remindAt > Date.now())
    parts.push(`Lembrete ${formatWhen(item.remindAt)}`);
  return {
    title: item.title || (first ? String(item.values[first.id]) : "—"),
    detail: parts.join(" · "),
  };
}

export function pendingCount(list: UserList) {
  return list.items.filter((i) => !i.done).length;
}
