import { openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import type { DiarizationStatus, SpeakerSegment, TranscriptWord, VoiceMemo } from "../types";
import { deleteAudio } from "./files";

type MemoRow = {
  id: string;
  created_at: number;
  duration_ms: number;
  audio_file: string;
  transcript: string;
  /** JSON de TranscriptWord[]. */
  words: string;
  /** JSON de SpeakerSegment[]. */
  speakers: string;
  diarization: DiarizationStatus;
  summary: string | null;
};

const DATABASE_VERSION = 4;

let db: SQLiteDatabase | null = null;

// Abre na primeira chamada. Fica fora do React porque o gravador também salva.
function getDb() {
  if (!db) {
    db = openDatabaseSync("voice-memos.db");
    migrate(db);
  }
  return db;
}

function migrate(db: SQLiteDatabase) {
  const version = db.getFirstSync<{ user_version: number }>("PRAGMA user_version")?.user_version ?? 0;
  if (version >= DATABASE_VERSION) return;

  if (version < 1) {
    db.execSync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS memos (
        id TEXT PRIMARY KEY NOT NULL,
        created_at INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        audio_file TEXT NOT NULL,
        transcript TEXT NOT NULL DEFAULT ''
      );
    `);
  }
  if (version < 2) {
    // Tempo de cada palavra, pra pular pro trecho tocando na transcrição.
    db.execSync(`ALTER TABLE memos ADD COLUMN words TEXT NOT NULL DEFAULT '[]';`);
  }
  if (version < 3) {
    // Separação de falantes. 'none' deixa os memos antigos como estão.
    db.execSync(`
      ALTER TABLE memos ADD COLUMN speakers TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE memos ADD COLUMN diarization TEXT NOT NULL DEFAULT 'none';
    `);
  }
  if (version < 4) {
    // Resumo do Hubby: gerado só quando pedem, guardado pra não gerar de novo.
    db.execSync(`ALTER TABLE memos ADD COLUMN summary TEXT;`);
  }
  // Próximas versões: if (version < 5) { ... }

  db.execSync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

function fromRow(row: MemoRow): VoiceMemo {
  return {
    id: row.id,
    createdAt: row.created_at,
    durationMs: row.duration_ms,
    audioFile: row.audio_file,
    transcript: row.transcript,
    words: parseArray(row.words),
    speakers: parseArray(row.speakers),
    diarization: row.diarization,
    summary: row.summary,
  };
}

function parseArray<T>(json: string): T[] {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}

/**
 * Memo novo. Com palavras, já entra "pending" pra separação de falantes; sem
 * palavras não há o que rotular.
 */
export async function insertMemo(memo: Omit<VoiceMemo, "speakers" | "diarization" | "summary">) {
  const diarization: DiarizationStatus = memo.words.length ? "pending" : "none";
  await getDb().runAsync(
    "INSERT INTO memos (id, created_at, duration_ms, audio_file, transcript, words, diarization) VALUES (?, ?, ?, ?, ?, ?, ?)",
    memo.id,
    memo.createdAt,
    Math.round(memo.durationMs),
    memo.audioFile,
    memo.transcript,
    JSON.stringify(memo.words),
    diarization,
  );
  return diarization;
}

export async function setSummary(id: string, summary: string) {
  await getDb().runAsync("UPDATE memos SET summary = ? WHERE id = ?", summary, id);
}

/** Só atualiza se o memo ainda existe (apagado no meio: o resultado some). */
export async function setDiarization(id: string, status: DiarizationStatus, speakers: SpeakerSegment[] = []) {
  await getDb().runAsync(
    "UPDATE memos SET diarization = ?, speakers = ? WHERE id = ?",
    status,
    JSON.stringify(speakers),
    id,
  );
}

export async function listPendingDiarization() {
  const rows = await getDb().getAllAsync<{ id: string }>(
    "SELECT id FROM memos WHERE diarization = 'pending' ORDER BY created_at",
  );
  return rows.map((r) => r.id);
}

export async function listMemos() {
  const rows = await getDb().getAllAsync<MemoRow>("SELECT * FROM memos ORDER BY created_at DESC");
  return rows.map(fromRow);
}

/** Memos com transcrição, só com o que a busca do Hubby usa. */
export async function searchableMemos() {
  const rows = await getDb().getAllAsync<
    Pick<MemoRow, "id" | "created_at" | "duration_ms" | "transcript" | "words">
  >(
    "SELECT id, created_at, duration_ms, transcript, words FROM memos WHERE transcript != '' ORDER BY created_at DESC",
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    durationMs: r.duration_ms,
    transcript: r.transcript,
    words: parseArray<TranscriptWord>(r.words),
  }));
}

export function getMemoSync(id: string) {
  const row = getDb().getFirstSync<MemoRow>("SELECT * FROM memos WHERE id = ?", id);
  return row ? fromRow(row) : null;
}

/** Apaga o registro e o arquivo de áudio. */
export async function deleteMemo(memo: VoiceMemo) {
  await getDb().runAsync("DELETE FROM memos WHERE id = ?", memo.id);
  deleteAudio(memo.audioFile);
}
