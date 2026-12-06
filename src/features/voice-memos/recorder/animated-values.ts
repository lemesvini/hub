import { makeMutable } from "react-native-reanimated";

// Valores lidos direto na thread de UI, sem re-render. Ficam fora do React
// porque quem escreve (gravador, touchpad) e quem lê (painel) são separados.

export const WAVE_BARS = 44;

/** Volumes (0–1) das barras da onda, do mais antigo pro mais novo. */
export const waveLevels = makeMutable<number[]>(silence());

/** Progresso do "segurar para salvar" no touchpad (0–1). */
export const holdProgress = makeMutable(0);

// Cópia no JS pra não ler o valor da thread de UI a cada evento.
let buffer = silence();

export function pushLevels(levels: number[]) {
  buffer = buffer.concat(levels).slice(-WAVE_BARS);
  waveLevels.value = buffer;
}

export function resetLevels() {
  buffer = silence();
  waveLevels.value = buffer;
}

function silence() {
  return new Array<number>(WAVE_BARS).fill(0);
}
