import { useReminderTaps } from "@/features/lists";
import { resumePendingDiarization } from "@/features/voice-memos";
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
  // Tocar num lembrete (item de lista com horário) abre a lista dele.
  useReminderTaps();

  // Memos que ficaram no meio da separação de falantes (app fechado) voltam pra fila.
  useEffect(() => {
    void resumePendingDiarization();
  }, []);

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Com UIViewControllerBasedStatusBarAppearance = YES, quem controla a
          status bar é cada tela do Stack — o <StatusBar hidden /> é ignorado. */}
      {/* O app é retrato; só o player do Spotify gira pra paisagem (os dois
          lados, acompanhando o aparelho). Precisa de "orientation": "default"
          no app.json pra o iOS declarar suporte a paisagem. */}
      <Stack screenOptions={{ headerShown: false, statusBarHidden: true, orientation: "portrait" }}>
        <Stack.Screen
          name="spotify"
          // A caixinha de CD desce até 16 pt da borda; o indicador de home some sozinho.
          options={{
            orientation: "landscape",
            animation: "fade",
            // Sair só pelo X: ele gira pra retrato antes de voltar (ver PlayerScreen).
            gestureEnabled: false,
            autoHideHomeIndicator: true,
            contentStyle: { backgroundColor: "#000" },
          }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}
