// Client ID do app criado no Spotify Developer Dashboard. Não é segredo (o
// fluxo é PKCE, sem client secret), mas fica fora do código: crie um
// `.env.local` com EXPO_PUBLIC_SPOTIFY_CLIENT_ID=<id>.
export const SPOTIFY_CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? "4103fc7e660b45c6bbc4efe5cfaad9e4";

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
