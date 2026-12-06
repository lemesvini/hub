// Só os campos que o player usa. Referência:
// https://developer.spotify.com/documentation/web-api/reference/get-information-about-the-users-current-playback

export type SpotifyImage = { url: string; width: number | null; height: number | null };

export type Device = {
  id: string | null;
  is_active: boolean;
  is_restricted: boolean;
  name: string;
  /** "computer", "smartphone", "speaker", "tv"… */
  type: string;
  volume_percent: number | null;
  supports_volume: boolean;
};

export type Track = {
  type: "track";
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  artists: { name: string }[];
  album: { name: string; images: SpotifyImage[] };
};

export type Episode = {
  type: "episode";
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  images: SpotifyImage[];
  show: { name: string; publisher: string; images: SpotifyImage[] };
};

export type PlayableItem = Track | Episode;

export type RepeatState = "off" | "track" | "context";

export type Disallows = Partial<
  Record<
    | "interrupting_playback"
    | "pausing"
    | "resuming"
    | "seeking"
    | "skipping_next"
    | "skipping_prev"
    | "toggling_repeat_context"
    | "toggling_shuffle"
    | "toggling_repeat_track"
    | "transferring_playback",
    boolean
  >
>;

export type PlaybackState = {
  device: Device;
  repeat_state: RepeatState;
  shuffle_state: boolean;
  context: { type: string; uri: string } | null;
  progress_ms: number | null;
  is_playing: boolean;
  item: PlayableItem | null;
  currently_playing_type: "track" | "episode" | "ad" | "unknown";
  actions: { disallows?: Disallows };
};
