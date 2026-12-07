import { spotifyFetch } from "./client";

// Perfil de quem está logado. `display_name` e `id` não pedem escopo extra.
// https://developer.spotify.com/documentation/web-api/reference/get-current-users-profile

export type SpotifyUser = {
  id: string;
  display_name: string | null;
  product?: string;
  images?: { url: string; width: number | null; height: number | null }[];
};

export function getCurrentUser() {
  return spotifyFetch<SpotifyUser>("/me");
}
