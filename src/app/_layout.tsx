import { fontFaces } from "@/theme/fonts";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

// Segura a splash até a Unbounded carregar, pra nenhum texto piscar em outra fonte.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts(fontFaces);

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Com UIViewControllerBasedStatusBarAppearance = YES, quem controla a
          status bar é cada tela do Stack — o <StatusBar hidden /> é ignorado. */}
      <Stack screenOptions={{ headerShown: false, statusBarHidden: true }} />
    </GestureHandlerRootView>
  );
}
