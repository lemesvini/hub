import { listsIntents } from "@/features/lists";
import { memosIntents } from "@/features/voice-memos";
import { openIntent } from "./open";
import type { AssistantIntent } from "./types";

/** Junta as intenções de cada feature, montadas agora (as listas mudam). */
export function getIntents(): AssistantIntent[] {
  return [...listsIntents(), ...memosIntents(), openIntent()];
}
