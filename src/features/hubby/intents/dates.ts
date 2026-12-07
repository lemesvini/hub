// O modelo não calcula datas: devolve as partes ("terça", "20h") e esta função
// pura calcula o horário. Formato e regras são desenho nosso (docs/hubby.md).

export const DIAS_SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"] as const;
export type DiaSemana = (typeof DIAS_SEMANA)[number];

export type Quando = {
  dia?:
    | { tipo: "hoje" | "amanha" | "depois_de_amanha" }
    | { tipo: "dia_da_semana"; valor: DiaSemana }
    | { tipo: "data"; dia: number; mes?: number }
    | { tipo: "daqui_a"; quantidade: number; unidade: "minutos" | "horas" | "dias" };
  /** 24h. "8 da noite" → { h: 20 }. */
  hora?: { h: number; m?: number };
};

/** Hora usada quando o pedido tem dia mas não tem hora (Proposta 10). */
export const HORA_PADRAO = 9;

function addDays(base: Date, days: number) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function at(base: Date, hora: Quando["hora"], horaPadrao: number) {
  const d = new Date(base);
  d.setHours(hora?.h ?? horaPadrao, hora?.m ?? 0, 0, 0);
  return d;
}

/**
 * Calcula o horário de um `Quando`, a partir de `agora` (horário local).
 * - "terça" = a próxima terça; se hoje for terça e o horário já passou, a da semana que vem.
 * - "dia 10" sem mês = o próximo dia 10 (pula meses que não têm o dia).
 * - Só hora: hoje, ou amanhã se já passou.
 * - Sem hora: `horaPadrao`. "daqui a N minutos/horas" ignora a hora.
 * Devolve null se não der pra calcular (sem dia e sem hora, data inválida).
 * "hoje" com horário que já passou volta no passado: quem chama decide o que fazer.
 */
export function resolveQuando(q: Quando, agora = new Date(), horaPadrao = HORA_PADRAO): Date | null {
  const { dia, hora } = q;
  if (hora && (hora.h < 0 || hora.h > 23 || (hora.m ?? 0) < 0 || (hora.m ?? 0) > 59)) return null;

  if (!dia) {
    if (!hora) return null;
    const d = at(agora, hora, horaPadrao);
    return d > agora ? d : addDays(d, 1);
  }

  switch (dia.tipo) {
    case "hoje":
      return at(agora, hora, horaPadrao);
    case "amanha":
      return at(addDays(agora, 1), hora, horaPadrao);
    case "depois_de_amanha":
      return at(addDays(agora, 2), hora, horaPadrao);

    case "dia_da_semana": {
      const alvo = DIAS_SEMANA.indexOf(dia.valor);
      if (alvo < 0) return null;
      const diff = (alvo - agora.getDay() + 7) % 7;
      const d = at(addDays(agora, diff), hora, horaPadrao);
      return d > agora ? d : addDays(d, 7);
    }

    case "data": {
      if (dia.mes != null) {
        if (dia.mes < 1 || dia.mes > 12) return null;
        for (let ano = agora.getFullYear(); ano <= agora.getFullYear() + 1; ano++) {
          const d = at(new Date(ano, dia.mes - 1, dia.dia), hora, horaPadrao);
          if (d.getMonth() !== dia.mes - 1 || d.getDate() !== dia.dia) return null; // 30/02
          if (d > agora) return d;
        }
        return null;
      }
      for (let i = 0; i < 13; i++) {
        const d = at(new Date(agora.getFullYear(), agora.getMonth() + i, dia.dia), hora, horaPadrao);
        if (d.getDate() !== dia.dia) continue; // mês sem esse dia
        if (d > agora) return d;
      }
      return null;
    }

    case "daqui_a": {
      if (dia.quantidade <= 0) return null;
      if (dia.unidade === "dias") return at(addDays(agora, dia.quantidade), hora, horaPadrao);
      const ms = dia.quantidade * (dia.unidade === "horas" ? 3_600_000 : 60_000);
      const d = new Date(agora.getTime() + ms);
      d.setSeconds(0, 0);
      return d;
    }
  }
}

/** "2026-12-08 20:00" no horário local. */
export function formatLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
