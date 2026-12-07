import VoiceRecorder from "../../../../modules/voice-recorder";
import { getMemoSync, listPendingDiarization, setDiarization } from "../storage/db";
import { audioFile } from "../storage/files";

// Separação de falantes em segundo plano: um memo por vez, depois de salvo.
// Nunca mostra alerta: o memo já está salvo, isso é um extra.

const queue: string[] = [];
let running = false;

// Avisa as telas abertas quando um memo termina (mesmo padrão do recorder-store).
const listeners = new Set<(id: string) => void>();

export function subscribeDiarization(listener: (id: string) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function enqueueDiarization(id: string) {
  if (queue.includes(id)) return;
  queue.push(id);
  void drain();
}

/** Memos que ficaram "pending" (app fechado no meio). Rodar ao abrir o app. */
export async function resumePendingDiarization() {
  try {
    for (const id of await listPendingDiarization()) enqueueDiarization(id);
  } catch (error) {
    console.warn("[voice-memos] separação de falantes (retomar):", error);
  }
}

async function drain() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      // Fica na fila enquanto roda: um enqueue repetido não duplica.
      await process(queue[0]);
      queue.shift();
    }
  } finally {
    running = false;
  }
}

async function process(id: string) {
  const memo = getMemoSync(id);
  if (!memo || memo.diarization !== "pending") return;
  const started = Date.now();
  try {
    const segments = await VoiceRecorder.diarize(audioFile(memo.audioFile).uri);
    const people = new Set(segments.map((s) => s.speaker)).size;
    console.log(`[voice-memos] separação de falantes: ${people} pessoa(s) em ${Date.now() - started} ms`);
    await setDiarization(id, "done", segments);
  } catch (error) {
    console.warn("[voice-memos] separação de falantes:", error);
    await setDiarization(id, "failed").catch(() => {});
  }
  for (const listener of listeners) listener(id);
}
