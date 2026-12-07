import { makeMutable } from "react-native-reanimated";
import { FM_MIN } from "./frequency";

// Posição da agulha, lida direto na thread de UI pela régua do painel. Quem
// escreve é o touchpad (enquanto arrasta, segue o dedo) e o store (depois,
// desliza até a estação). Fica fora do React pelo mesmo motivo da onda do
// gravador: quem escreve e quem lê são componentes separados.

/** Pixels da régua por MHz. O arrasto no touchpad usa a mesma escala: a régua anda junto com o dedo. */
export const PX_PER_MHZ = 36;

/** Frequência sob a agulha. */
export const dialFrequency = makeMutable(FM_MIN);
