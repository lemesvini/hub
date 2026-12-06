import { AuthRequest, ResponseType, exchangeCodeAsync } from "expo-auth-session";
import { REDIRECT_URI, SCOPES, SPOTIFY_CLIENT_ID, discovery } from "../config";
import { clearSession, saveTokens } from "./session-store";

let pending: Promise<boolean> | null = null;

/**
 * Login com Authorization Code + PKCE: abre o Spotify num
 * ASWebAuthenticationSession, troca o code pelos tokens e guarda no Keychain.
 * Devolve false se o usuário cancelar. Dois toques seguidos dividem o mesmo login.
 */
export function login(): Promise<boolean> {
  pending ??= run().finally(() => {
    pending = null;
  });
  return pending;
}

async function run(): Promise<boolean> {
  if (!SPOTIFY_CLIENT_ID) {
    throw new Error("Defina EXPO_PUBLIC_SPOTIFY_CLIENT_ID no .env.local.");
  }

  const request = new AuthRequest({
    clientId: SPOTIFY_CLIENT_ID,
    scopes: SCOPES,
    redirectUri: REDIRECT_URI,
    responseType: ResponseType.Code,
    usePKCE: true,
  });
  const result = await request.promptAsync(discovery);

  if (result.type === "error") {
    throw new Error(result.error?.description ?? result.params.error ?? "Falha no login do Spotify.");
  }
  if (result.type !== "success") return false;

  const tokens = await exchangeCodeAsync(
    {
      clientId: SPOTIFY_CLIENT_ID,
      code: result.params.code,
      redirectUri: REDIRECT_URI,
      extraParams: { code_verifier: request.codeVerifier ?? "" },
    },
    discovery,
  );
  saveTokens(tokens);
  return true;
}

/** O Spotify não tem endpoint de revogação: sair é esquecer os tokens. */
export function logout() {
  clearSession();
}
