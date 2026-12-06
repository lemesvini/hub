import { NativeModule, requireNativeModule } from "expo";

declare class TouchHapticsModule extends NativeModule<Record<never, never>> {
  /** Toca um padrão AHAP (JSON) no CHHapticEngine. */
  play(ahap: string): void;
}

export default requireNativeModule<TouchHapticsModule>("TouchHaptics");
