import { makeMutable } from "react-native-reanimated";

// Medidas do design (docs/hubby-design.png), em fração da altura da tela.

/** Quanto o botão power (e a onda) subiu em relação ao design (pedido do Vini). */
const POWER_RAISE = 50;
/** Centro do botão power e da onda (pt): perto do meio do deck. */
export function powerCenterY(screenHeight: number) {
  return screenHeight * 0.41 - POWER_RAISE;
}
/**
 * Altura do painel preto do topo com o Hubby aberto (o deck tem 0,6). Termina
 * logo acima da onda: sobe junto com o botão pra manter a mesma folga.
 */
export function panelHeight(screenHeight: number) {
  return screenHeight * 0.3 - POWER_RAISE;
}
/** Altura da faixa da onda, centrada no botão power. */
export const WAVE_HEIGHT = 0.07;
/** Olhos no item do deck: um pouco maiores que no painel; encolhem ao abrir. */
export const DECK_EYES_SCALE = 1.6;

// Valores lidos na thread de UI, sem re-render. Quem escreve é o hubby-store;
// quem lê são o botão power e o painel.

/** 0 = deck normal, 1 = Hubby aberto (deck encolhido no painel do topo). */
export const openProgress = makeMutable(0);
/** 0 = botão power normal, 1 = crescido (ouvindo). */
export const powerGrow = makeMutable(0);
/** 0 = solto, 1 = dedo no botão power (fica mais largo enquanto apertado). */
export const powerPress = makeMutable(0);
/** 0 = normal, 1 = arrastou pra esquerda segurando: soltar cancela (ícone vira X). */
export const powerCancel = makeMutable(0);
/** Soco no touchpad: o rosto é jogado pro lado (pt) e amassa (escala), e volta na mola. */
export const faceKickX = makeMutable(0);
export const faceKickScale = makeMutable(1);
/** Pulo (feliz, negativo) ou afundada (triste), em pt; e o giro do tranco, em graus. */
export const faceKickY = makeMutable(0);
export const faceKickRot = makeMutable(0);
/** Carinho: o rosto se inclina na direção do dedo (−1 a 1). */
export const petLean = makeMutable(0);
/** Carinho carregando (0–1): o rosto vai crescendo até o super. */
export const petCharge = makeMutable(0);
/** Pra onde o rosto olha, de fora do humor (pt): o onboarding segue o dedo. */
export const faceLookX = makeMutable(0);
export const faceLookY = makeMutable(0);
