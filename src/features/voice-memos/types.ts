import type { SpeakerSegment, TranscriptWord } from "../../../modules/voice-recorder";

export type { SpeakerSegment, TranscriptWord };

export type DiarizationStatus =
  | "none" // memo de antes da separação de falantes, ou sem palavras pra rotular
  | "pending" // salvo, esperando ou rodando
  | "done" // terminou (pode ter achado só 1 pessoa)
  | "failed"; // deu erro; não tenta de novo

export type VoiceMemo = {
  id: string;
  createdAt: number;
  durationMs: number;
  /** Só o nome (`<id>.m4a`): o caminho do container do iOS muda entre instalações. */
  audioFile: string;
  transcript: string;
  /** Palavras com o tempo no áudio. Vazio em memos antigos ou sem transcrição. */
  words: TranscriptWord[];
  /** Quem fala em cada trecho do áudio. Cru: o cruzamento com `words` é feito na hora. */
  speakers: SpeakerSegment[];
  diarization: DiarizationStatus;
  /** Resumo do Hubby; null até alguém pedir. */
  summary: string | null;
};

/**
 * idle → preparing → recording ⇄ paused → saving → saved → idle
 * Qualquer passo pode cair em error, que também volta pra idle sozinho.
 */
export type RecorderStatus = "idle" | "preparing" | "recording" | "paused" | "saving" | "saved" | "error";
