import { NativeModule, requireNativeModule } from "expo";

export type LevelEvent = {
  /** Volumes de 0 a 1, um a cada ~25 ms, do mais antigo pro mais novo. */
  levels: number[];
  /** Duração gravada até agora (sem contar pausas). */
  durationMs: number;
};

export type TranscriptEvent = {
  /** Texto inteiro até agora, incluindo o trecho ainda em revisão. */
  text: string;
};

export type TranscriptWord = {
  text: string;
  /** Início e fim da palavra no arquivo gravado. */
  startMs: number;
  endMs: number;
};

export type SpeakerSegment = {
  /** 0, 1, 2… na ordem em que cada pessoa fala pela primeira vez. */
  speaker: number;
  /** Início e fim do trecho no arquivo gravado (mesma base de TranscriptWord). */
  startMs: number;
  endMs: number;
};

export type TranscriptErrorEvent = {
  message: string;
};

type VoiceRecorderEvents = {
  onLevel(event: LevelEvent): void;
  onTranscript(event: TranscriptEvent): void;
  /** A transcrição parou no meio da gravação; o áudio continua. */
  onTranscriptError(event: TranscriptErrorEvent): void;
  /** O sistema pausou a gravação (ligação, Siri, outro app). */
  onInterrupt(event: Record<string, never>): void;
};

declare class VoiceRecorderModule extends NativeModule<VoiceRecorderEvents> {
  requestPermissions(): Promise<{ microphone: boolean; speech: boolean }>;
  /**
   * Abre `fileUri` (file://, .m4a) e começa a gravar. Na primeira vez pode
   * demorar: baixa o modelo de transcrição do idioma.
   */
  start(
    fileUri: string,
    locale: string,
  ): Promise<{ transcribing: boolean; /** Por que não há transcrição. */ transcriptionError?: string }>;
  pause(): void;
  resume(): void;
  /** Fecha o arquivo. `words` traz o tempo de cada palavra no áudio. */
  stop(): Promise<{ durationMs: number; transcript: string; words: TranscriptWord[] }>;
  /** Para e apaga o arquivo. */
  cancel(): Promise<void>;
  /**
   * Separa quem fala em cada trecho de um memo já gravado (`fileUri`, file://).
   * Roda no aparelho, sem rede. Áudio com menos de 3 s devolve lista vazia.
   */
  diarize(fileUri: string): Promise<SpeakerSegment[]>;
}

export default requireNativeModule<VoiceRecorderModule>("VoiceRecorder");
