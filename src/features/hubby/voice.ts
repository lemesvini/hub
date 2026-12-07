import { File, Paths } from "expo-file-system";
import { makeMutable } from "react-native-reanimated";
import VoiceRecorder from "../../../modules/voice-recorder";

// Microfone do Hubby: o mesmo VoiceRecorder (SpeechAnalyzer) dos voice memos.
// O áudio vai pra um arquivo temporário em cache, apagado no fim.

const LOCALE = "pt-BR";
/** Mesmo número de barras da onda dos voice memos. */
export const WAVE_BARS = 44;

// Silêncio (Proposta 2, só no modo toque): depois de ouvir voz, ~1,5 s abaixo
// do limiar encerra sozinho. Limiares escolhidos por nós — ajustar no aparelho.
const VOICE_LEVEL = 0.18;
const SILENCE_LEVEL = 0.08;
const SILENCE_MS = 1500;

/** Volumes (0–1) das barras da onda do Hubby, lidos na thread de UI. */
export const hubbyLevels = makeMutable<number[]>(silence());

type Callbacks = { onTranscript: (text: string) => void; onSilence: () => void };
type Subscription = ReturnType<typeof VoiceRecorder.addListener>;

let subscriptions: Subscription[] = [];
let file: File | null = null;
let buffer = silence();
/** Promessa do start em andamento: soltar o botão antes dela terminar espera por ela. */
let starting: Promise<void> | null = null;

function silence() {
  return new Array<number>(WAVE_BARS).fill(0);
}

function resetLevels() {
  buffer = silence();
  hubbyLevels.value = buffer;
}

function unlisten() {
  subscriptions.forEach((s) => s.remove());
  subscriptions = [];
}

function deleteFile() {
  try {
    if (file?.exists) file.delete();
  } catch (e) {
    console.warn("[hubby] apagar áudio:", e);
  }
  file = null;
}

/** Liga o microfone. Joga erro sem permissão. Os listeners do módulo são globais: só assina enquanto ouve. */
export function startVoice({ onTranscript, onSilence }: Callbacks) {
  starting = (async () => {
    const { microphone } = await VoiceRecorder.requestPermissions();
    if (!microphone) throw new Error("Sem acesso ao microfone. Libere em Ajustes.");

    resetLevels();
    let heardVoice = false;
    let silentSince: number | null = null;
    let silenced = false;

    subscriptions = [
      VoiceRecorder.addListener("onLevel", ({ levels }) => {
        buffer = buffer.concat(levels).slice(-WAVE_BARS);
        hubbyLevels.value = buffer;
        const peak = Math.max(...levels, 0);
        if (peak >= VOICE_LEVEL) {
          heardVoice = true;
          silentSince = null;
        } else if (heardVoice && peak < SILENCE_LEVEL) {
          silentSince ??= Date.now();
          if (!silenced && Date.now() - silentSince >= SILENCE_MS) {
            silenced = true;
            onSilence();
          }
        }
      }),
      VoiceRecorder.addListener("onTranscript", ({ text }) => onTranscript(text)),
    ];

    file = new File(Paths.cache, `hubby-${Date.now()}.m4a`);
    const { transcriptionError } = await VoiceRecorder.start(file.uri, LOCALE);
    if (transcriptionError) {
      // Sem transcrição o Hubby não serve: para o gravador antes de avisar.
      await VoiceRecorder.cancel().catch(() => {});
      throw new Error(`Sem transcrição: ${transcriptionError}`);
    }
  })();
  return starting.catch((e) => {
    starting = null;
    unlisten();
    deleteFile();
    resetLevels();
    throw e;
  });
}

/** Para e devolve a transcrição final (vazia se não ouviu nada). */
export async function stopVoice(): Promise<string> {
  try {
    await starting;
  } catch {
    return "";
  }
  starting = null;
  try {
    const { transcript } = await VoiceRecorder.stop();
    return transcript;
  } finally {
    unlisten();
    deleteFile();
    resetLevels();
  }
}

/** Para sem usar o que ouviu (fechou o Hubby, digitou no lugar). */
export async function cancelVoice() {
  try {
    await starting;
  } catch {
    return;
  }
  starting = null;
  try {
    await VoiceRecorder.cancel();
  } catch (e) {
    console.warn("[hubby] cancelar microfone:", e);
  } finally {
    unlisten();
    deleteFile();
    resetLevels();
  }
}
