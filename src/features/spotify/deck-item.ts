import type { DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { Alert } from "react-native";
import { getCurrentUser } from "./api/user";
import { login, logout } from "./auth/auth";
import { PlayerDescription, PlayerTitle } from "./components/deck-title";
import { getSnapshot as getSession } from "./auth/session-store";
import { useSpotifyLoggedIn } from "./player/use-player";

const image = require("../../../assets/discman-girando.gif");

/**
 * Item do deck. ← Login/Sair (troca conforme a sessão) · → mostra num alerta
 * a conta logada · ↓ abre o player em paisagem, pedindo login antes se ainda
 * não houver sessão.
 */
export function useSpotifyItem(): DeckItem {
  const loggedIn = useSpotifyLoggedIn();
  return {
    key: "spotify",
    title: PlayerTitle,
    description: PlayerDescription,
    image,
    buttons: [
      loggedIn
        ? { position: "left", icon: "rectangle.portrait.and.arrow.right", title: "Sair", onPress: logout }
        : { position: "left", icon: "person.crop.circle", title: "Login", onPress: () => void signIn() },
      { position: "right", icon: "person.text.rectangle", title: "Conta", onPress: () => void showAccount() },
      { position: "down", icon: "play.fill", title: "Iniciar player", onPress: () => void openPlayer() },
    ],
  };
}

async function signIn() {
  try {
    return await login();
  } catch (error) {
    Alert.alert("Spotify", error instanceof Error ? error.message : "Não foi possível entrar.");
    return false;
  }
}

async function showAccount() {
  if (!getSession()) {
    Alert.alert("Spotify", "Nenhuma conta conectada. Use o Login à esquerda.");
    return;
  }
  try {
    const user = await getCurrentUser();
    const name = user?.display_name || user?.id;
    if (!name) throw new Error("O Spotify não devolveu o perfil.");
    Alert.alert("Tudo certo", `Conectado como ${name}.`);
  } catch (error) {
    Alert.alert("Spotify", error instanceof Error ? error.message : "Não foi possível ler a conta.");
  }
}

async function openPlayer() {
  if (!getSession() && !(await signIn())) return;
  router.push("/spotify");
}
