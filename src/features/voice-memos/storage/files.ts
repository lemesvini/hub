import { Directory, File, Paths } from "expo-file-system";

// Fica em Documents, que o sistema não limpa.
function memosDir() {
  return new Directory(Paths.document, "voice-memos");
}

export function ensureMemosDir() {
  const dir = memosDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
}

export function audioFile(name: string) {
  return new File(memosDir(), name);
}

export function deleteAudio(name: string) {
  const file = audioFile(name);
  if (file.exists) file.delete();
}
