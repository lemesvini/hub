// API pública da feature: o resto do app importa só daqui.
export { MarauderPanel } from "./components/marauder-panel";
export { MarauderTouchpad } from "./components/marauder-touchpad";
export { marauderItem } from "./deck-item";
export { connectOnLaunch } from "./marauder-store";
export { openMarauder } from "./menu/menu";
export { useMarauderMenu } from "./menu/menu-store";
export { MarauderDebugScreen } from "./screens/debug-screen";
export { useMarauderConnected } from "./use-marauder";
