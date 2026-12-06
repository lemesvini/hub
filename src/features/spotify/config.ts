// Client ID do app "hub" no Spotify Developer Dashboard. Fica fixo no código
// de propósito: não é segredo (o fluxo é PKCE, sem client secret) e assim vale
// igual em build local, EAS Build e EAS Update, sem depender de .env.
export const SPOTIFY_CLIENT_ID = "4103fc7e660b45c6bbc4efe5cfaad9e4";

// Precisa estar cadastrada, idêntica, em "Redirect URIs" no dashboard.
// O ASWebAuthenticationSession captura o retorno pelo scheme `hub`.
export const REDIRECT_URI = "hub://spotify-callback";

export const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
];

export const discovery = {
  authorizationEndpoint: "https://accounts.spotify.com/authorize",
  tokenEndpoint: "https://accounts.spotify.com/api/token",
};

export const API_BASE = "https://api.spotify.com/v1";
