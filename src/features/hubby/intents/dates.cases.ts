// Casos de teste do dates.ts, rodados na tela de debug (o projeto não tem test runner).
import { formatLocal, resolveQuando, type Quando } from "./dates";

/** Segunda-feira, 7/12/2026, 15:00 (local). */
const AGORA = new Date(2026, 11, 7, 15, 0);

type Case = { nome: string; quando: Quando; esperado: string | null };

export const DATE_CASES: Case[] = [
  { nome: "terça 20h", quando: { dia: { tipo: "dia_da_semana", valor: "terca" }, hora: { h: 20 } }, esperado: "2026-12-08 20:00" },
  { nome: "segunda 20h (hoje, ainda vai)", quando: { dia: { tipo: "dia_da_semana", valor: "segunda" }, hora: { h: 20 } }, esperado: "2026-12-07 20:00" },
  { nome: "segunda 10h (hoje, já passou)", quando: { dia: { tipo: "dia_da_semana", valor: "segunda" }, hora: { h: 10 } }, esperado: "2026-12-14 10:00" },
  { nome: "sexta 18:15", quando: { dia: { tipo: "dia_da_semana", valor: "sexta" }, hora: { h: 18, m: 15 } }, esperado: "2026-12-11 18:15" },
  { nome: "domingo sem hora", quando: { dia: { tipo: "dia_da_semana", valor: "domingo" } }, esperado: "2026-12-13 09:00" },
  { nome: "amanhã 9h", quando: { dia: { tipo: "amanha" }, hora: { h: 9 } }, esperado: "2026-12-08 09:00" },
  { nome: "amanhã sem hora", quando: { dia: { tipo: "amanha" } }, esperado: "2026-12-08 09:00" },
  { nome: "depois de amanhã 7:30", quando: { dia: { tipo: "depois_de_amanha" }, hora: { h: 7, m: 30 } }, esperado: "2026-12-09 07:30" },
  { nome: "hoje 20h", quando: { dia: { tipo: "hoje" }, hora: { h: 20 } }, esperado: "2026-12-07 20:00" },
  { nome: "daqui a 30 minutos", quando: { dia: { tipo: "daqui_a", quantidade: 30, unidade: "minutos" } }, esperado: "2026-12-07 15:30" },
  { nome: "daqui a 2 horas", quando: { dia: { tipo: "daqui_a", quantidade: 2, unidade: "horas" } }, esperado: "2026-12-07 17:00" },
  { nome: "daqui a 3 dias sem hora", quando: { dia: { tipo: "daqui_a", quantidade: 3, unidade: "dias" } }, esperado: "2026-12-10 09:00" },
  { nome: "dia 10 sem mês", quando: { dia: { tipo: "data", dia: 10 } }, esperado: "2026-12-10 09:00" },
  { nome: "dia 5 sem mês (já passou)", quando: { dia: { tipo: "data", dia: 5 } }, esperado: "2027-01-05 09:00" },
  { nome: "dia 7 sem hora (9h já passou)", quando: { dia: { tipo: "data", dia: 7 } }, esperado: "2027-01-07 09:00" },
  { nome: "dia 7 às 18h (hoje, ainda vai)", quando: { dia: { tipo: "data", dia: 7 }, hora: { h: 18 } }, esperado: "2026-12-07 18:00" },
  { nome: "25/12", quando: { dia: { tipo: "data", dia: 25, mes: 12 } }, esperado: "2026-12-25 09:00" },
  { nome: "1/3 (ano que vem)", quando: { dia: { tipo: "data", dia: 1, mes: 3 } }, esperado: "2027-03-01 09:00" },
  { nome: "30/2 (não existe)", quando: { dia: { tipo: "data", dia: 30, mes: 2 } }, esperado: null },
  { nome: "só 20h", quando: { hora: { h: 20 } }, esperado: "2026-12-07 20:00" },
  { nome: "só 8h (amanhã)", quando: { hora: { h: 8 } }, esperado: "2026-12-08 08:00" },
  { nome: "nada", quando: {}, esperado: null },
  { nome: "hora 25 (inválida)", quando: { hora: { h: 25 } }, esperado: null },
];

export type DateCaseResult = { nome: string; ok: boolean; esperado: string | null; obtido: string | null };

export function runDateCases(): DateCaseResult[] {
  return DATE_CASES.map((c) => {
    const d = resolveQuando(c.quando, AGORA);
    const obtido = d ? formatLocal(d) : null;
    return { nome: c.nome, ok: obtido === c.esperado, esperado: c.esperado, obtido };
  });
}
