import { Directory, File, Paths, type DownloadTask } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { excludeFromBackup } from "../../../../modules/file-backup";

// Qwen3.5-2B (Apache 2.0) quantizado em Q4_K_M pela unsloth. Commit fixado:
// o arquivo nunca muda sozinho. Nome, tamanho e commit vêm da API do Hugging
// Face (huggingface.co/api/models/unsloth/Qwen3.5-2B-GGUF).
export const MODEL_REPO = "unsloth/Qwen3.5-2B-GGUF";
export const MODEL_COMMIT = "f6d5376be1edb4d416d56da11e5397a961aca8ae";
export const MODEL_FILE = "Qwen3.5-2B-Q4_K_M.gguf";
export const MODEL_BYTES = 1_280_835_840;
const MODEL_URL = `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_COMMIT}/${MODEL_FILE}`;

/** Folga além do arquivo, pra não deixar o iPhone sem espaço nenhum. */
const SPACE_MARGIN = 500 * 1024 * 1024;

// Em Documents (o iOS não apaga), marcado como fora do backup do iCloud.
const dir = new Directory(Paths.document, "hubby");
const finalFile = new File(dir, MODEL_FILE);
const partFile = new File(dir, `${MODEL_FILE}.part`);

export type ModelFileStatus = "missing" | "downloading" | "ready" | "error";

type State = {
  status: ModelFileStatus;
  /** 0–1 durante o download. */
  progress: number;
  error: string | null;
};

let state: State = {
  status: finalFile.exists && finalFile.size === MODEL_BYTES ? "ready" : "missing",
  progress: 0,
  error: null,
};
const listeners = new Set<() => void>();
let task: DownloadTask | null = null;

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useModelFile() {
  return useSyncExternalStore(subscribe, () => state);
}

export function getModelFileState() {
  return state;
}

/** URI do modelo pronto pro `initLlama`, ou null se ainda não foi baixado. */
export function modelUri() {
  return state.status === "ready" ? finalFile.uri : null;
}

export function formatBytes(bytes: number) {
  return `${(bytes / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
}

function deletePart() {
  if (partFile.exists) partFile.delete();
}

/**
 * Baixa o modelo. Sessão de background do iOS (padrão do `createDownloadTask`):
 * continua com o app em segundo plano. Se o app for fechado no meio, o próximo
 * download começa do zero.
 */
export async function downloadModel() {
  if (state.status === "downloading" || state.status === "ready") return;

  const needed = MODEL_BYTES + SPACE_MARGIN;
  if (Paths.availableDiskSpace < needed) {
    set({
      status: "error",
      error: `Sem espaço: precisa de ${formatBytes(needed)} livres (tem ${formatBytes(Paths.availableDiskSpace)}).`,
    });
    return;
  }

  dir.create({ intermediates: true, idempotent: true });
  deletePart();
  set({ status: "downloading", progress: 0, error: null });

  task = File.createDownloadTask(MODEL_URL, partFile, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const total = totalBytes > 0 ? totalBytes : MODEL_BYTES;
      set({ progress: Math.min(1, bytesWritten / total) });
    },
  });

  try {
    const file = await task.downloadAsync();
    if (!file) return; // pausado
    if (file.size !== MODEL_BYTES) {
      throw new Error(`Arquivo incompleto (${file.size ?? 0} de ${MODEL_BYTES} bytes).`);
    }
    if (finalFile.exists) finalFile.delete();
    await file.move(finalFile);
    excludeFromBackup(finalFile.uri);
    set({ status: "ready", progress: 1 });
  } catch (error) {
    deletePart();
    if (task?.state === "cancelled") {
      set({ status: "missing", progress: 0 });
    } else {
      console.warn("[hubby] download do modelo:", error);
      set({ status: "error", error: error instanceof Error ? error.message : String(error) });
    }
  } finally {
    task?.release();
    task = null;
  }
}

export function cancelDownload() {
  task?.cancel();
}

export function deleteModel() {
  cancelDownload();
  deletePart();
  if (finalFile.exists) finalFile.delete();
  set({ status: "missing", progress: 0, error: null });
}
