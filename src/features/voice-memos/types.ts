import type { TranscriptWord } from "../../../modules/voice-recorder";

export type { TranscriptWord };

export type VoiceMemo = {
  id: string;
  createdAt: number;
  durationMs: number;
  /** Só o nome (`<id>.m4a`): o caminho do container do iOS muda entre instalações. */
  audioFile: string;
  transcript: string;
  /** Palavras com o tempo no áudio. Vazio em memos antigos ou sem transcrição. */
  words: TranscriptWord[];
};

/**
 * idle → preparing → recording ⇄ paused → saving → saved → idle
 * Qualquer passo pode cair em error, que também volta pra idle sozinho.
 */
export type RecorderStatus = "idle" | "preparing" | "recording" | "paused" | "saving" | "saved" | "error";
