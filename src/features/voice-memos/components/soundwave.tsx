import { Soundwave as Wave } from "@/components/soundwave";
import { colors } from "@/theme/colors";
import type { StyleProp, ViewStyle } from "react-native";
import { holdProgress, WAVE_BARS, waveLevels } from "../recorder/animated-values";

/**
 * Onda da gravação: o mais novo entra pela direita. Enquanto o touchpad é
 * segurado, as barras ficam laranja da esquerda pra direita até salvar.
 */
export function Soundwave({ dimmed, style }: { dimmed?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Wave
      levels={waveLevels}
      bars={WAVE_BARS}
      color="#fff"
      fill={holdProgress}
      fillColor={colors.laranja}
      dimmed={dimmed}
      style={style}
    />
  );
}
