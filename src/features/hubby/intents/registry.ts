import { listsIntents } from "@/features/lists";
import type { AssistantIntent } from "./types";

/** Junta as intenções de cada feature, montadas agora (as listas mudam). */
export function getIntents(): AssistantIntent[] {
  return [...listsIntents()];
}
