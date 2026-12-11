// API pública da feature: o resto do app importa só daqui.
export { memosIntents } from "./assistant";
export { RecorderPanel } from "./components/recorder-panel";
export { RecorderTouchpad } from "./components/recorder-touchpad";
export { voiceMemosItem } from "./deck-item";
export { resumePendingDiarization } from "./diarization/diarization-queue";
export { getSnapshot as getRecorderState } from "./recorder/recorder-store";
export { useRecorder } from "./recorder/use-recorder";
export { MemoDetailScreen } from "./screens/memo-detail-screen";
export { MemoListScreen } from "./screens/memo-list-screen";
export type { RecorderStatus, VoiceMemo } from "./types";
