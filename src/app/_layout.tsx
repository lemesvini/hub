import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";


export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Com UIViewControllerBasedStatusBarAppearance = YES, quem controla a
          status bar é cada tela do Stack — o <StatusBar hidden /> é ignorado. */}
      <Stack screenOptions={{ headerShown: false, statusBarHidden: true }} />
    </GestureHandlerRootView>
  );
}
