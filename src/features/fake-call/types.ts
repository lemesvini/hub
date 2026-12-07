export type { FakeCaller } from "../../../modules/fake-call";

/** Chamada agendada no Supabase, ainda por tocar. */
export type ActiveCall = {
  /** id da linha em `fake_calls`; serve para cancelar. */
  id: string;
  /** ms desde a época. */
  fireAt: number;
  callerName: string;
};
