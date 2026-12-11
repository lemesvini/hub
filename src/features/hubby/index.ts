// API pública da feature: o resto do app importa só daqui.
export { HubbyPowerButton } from "./components/power-button";
export { HubbyTouchpad } from "./components/hubby-touchpad";
export { HubbyView } from "./components/hubby-view";
export { OnboardingTouchpad } from "./components/onboarding-touchpad";
export { startOnboarding, useOnboarding } from "./onboarding";
export { hubbyItem } from "./deck-item";
export { showDeckNotice } from "./deck-notice";
export { useHubby } from "./hubby-store";
export type { AnswerResult, AssistantIntent, IntentExample, IntentResult } from "./intents/types";
export { HubbyDebugScreen } from "./screens/debug-screen";
