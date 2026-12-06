import { refreshAsync, type TokenResponse } from "expo-auth-session";
import * as SecureStore from "expo-secure-store";
import { SPOTIFY_CLIENT_ID, discovery } from "../config";

export type SpotifySession = {
  accessToken: string;
  refreshToken: string;
  /** Epoch em ms. */
  expiresAt: number;
};

export class NotLoggedInError extends Error {
  constructor() {
    super("Faça login no Spotify.");
  }
}

const KEY = "spotify.session";
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
// Renova um pouco antes de expirar, pra nenhuma chamada sair com token vencido.
const MARGIN_MS = 60_000;

// Estado fora do React, igual ao recorder-store: o botão do deck faz login
// e logout direto no onPress. Lido do Keychain já na carga do módulo.
let session: SpotifySession | null = read();
const listeners = new Set<() => void>();

function read(): SpotifySession | null {
  try {
    const raw = SecureStore.getItem(KEY, OPTIONS);
    return raw ? (JSON.parse(raw) as SpotifySession) : null;
  } catch {
    return null;
  }
}

function setSession(next: SpotifySession | null) {
  session = next;
  if (next) SecureStore.setItem(KEY, JSON.stringify(next), OPTIONS);
  else void SecureStore.deleteItemAsync(KEY, OPTIONS);
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot() {
  return session;
}

/** Guarda os tokens recebidos do Spotify (login ou refresh). */
export function saveTokens(tokens: TokenResponse, previousRefreshToken?: string) {
  // No refresh o Spotify pode não mandar refresh token novo: aí vale o antigo.
  const refreshToken = tokens.refreshToken ?? previousRefreshToken;
  if (!refreshToken) throw new Error("O Spotify não devolveu refresh token.");
  setSession({
    accessToken: tokens.accessToken,
    refreshToken,
    expiresAt: (tokens.issuedAt + (tokens.expiresIn ?? 3600)) * 1000,
  });
}

export function clearSession() {
  setSession(null);
}

let refreshing: Promise<string> | null = null;

/**
 * Access token válido, renovando se precisar. Várias chamadas ao mesmo tempo
 * dividem um único refresh. `force` renova mesmo dentro da validade (após 401).
 */
export async function getAccessToken({ force = false } = {}): Promise<string> {
  const current = session;
  if (!current) throw new NotLoggedInError();
  if (!force && current.expiresAt - MARGIN_MS > Date.now()) return current.accessToken;

  refreshing ??= refresh(current).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function refresh(current: SpotifySession): Promise<string> {
  try {
    const tokens = await refreshAsync(
      { clientId: SPOTIFY_CLIENT_ID, refreshToken: current.refreshToken },
      discovery,
    );
    saveTokens(tokens, current.refreshToken);
    return tokens.accessToken;
  } catch (error) {
    // Refresh token vencido (6 meses) ou revogado: só um login novo resolve.
    if ((error as { code?: string }).code === "invalid_grant") {
      clearSession();
      throw new NotLoggedInError();
    }
    throw error;
  }
}
