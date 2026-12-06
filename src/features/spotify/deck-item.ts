import type { DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { Alert } from "react-native";
import { login, logout } from "./auth/auth";
import { getSnapshot as getSession } from "./auth/session-store";
import { useSpotifyLoggedIn } from "./player/use-player";

const image = require("../../../assets/spotify.png");

/**
 * Item do deck. ← Login/Sair (troca conforme a sessão) · ↓ abre o player em
 * paisagem, pedindo login antes se ainda não houver sessão.
 */
export function useSpotifyItem(): DeckItem {
  const loggedIn = useSpotifyLoggedIn();
  return {
    key: "spotify",
    image,
    buttons: [
      loggedIn
        ? { position: "left", icon: "rectangle.portrait.and.arrow.right", title: "Sair", onPress: logout }
        : { position: "left", icon: "person.crop.circle", title: "Login", onPress: () => void signIn() },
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

async function openPlayer() {
  if (!getSession() && !(await signIn())) return;
  router.push("/spotify");
}
