import { openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import type { TranscriptWord, VoiceMemo } from "../types";
import { deleteAudio } from "./files";

type MemoRow = {
  id: string;
  created_at: number;
  duration_ms: number;
  audio_file: string;
  transcript: string;
  /** JSON de TranscriptWord[]. */
  words: string;
};

const DATABASE_VERSION = 2;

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
  // Próximas versões: if (version < 3) { ... }

  db.execSync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

function fromRow(row: MemoRow): VoiceMemo {
  return {
    id: row.id,
    createdAt: row.created_at,
    durationMs: row.duration_ms,
    audioFile: row.audio_file,
    transcript: row.transcript,
    words: parseWords(row.words),
  };
}

function parseWords(json: string): TranscriptWord[] {
  try {
    const words: unknown = JSON.parse(json);
    return Array.isArray(words) ? (words as TranscriptWord[]) : [];
  } catch {
    return [];
  }
}

export async function insertMemo(memo: VoiceMemo) {
  await getDb().runAsync(
    "INSERT INTO memos (id, created_at, duration_ms, audio_file, transcript, words) VALUES (?, ?, ?, ?, ?, ?)",
    memo.id,
    memo.createdAt,
    Math.round(memo.durationMs),
    memo.audioFile,
    memo.transcript,
    JSON.stringify(memo.words),
  );
}

export async function listMemos() {
  const rows = await getDb().getAllAsync<MemoRow>("SELECT * FROM memos ORDER BY created_at DESC");
  return rows.map(fromRow);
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
