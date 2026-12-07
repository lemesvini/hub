import Storage from "expo-sqlite/kv-store";

// Atividades recentes do Hubby, só no aparelho (mesmo padrão da lists).
const KEY = "hubby.activity";
/** Quantas guardar (Proposta 11). */
export const MAX_ACTIVITIES = 50;

export type ActivityStatus = "feito" | "desfeito" | "erro";

export type Activity = {
  id: string;
  /** Quando foi (ms). */
  at: number;
  /** O que a pessoa pediu. */
  texto: string;
  /** Confirmação ou mensagem de erro. */
  resumo: string;
  intent: string;
  status: ActivityStatus;
  link?: string;
  /** Dados pro `desfazer` da intenção (JSON). */
  desfazer?: unknown;
};

export function loadActivities(): Activity[] {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw == null ? [] : (JSON.parse(raw) as Activity[]);
  } catch {
    return [];
  }
}

export function saveActivities(activities: Activity[]) {
  Storage.setItemSync(KEY, JSON.stringify(activities.slice(0, MAX_ACTIVITIES)));
}
