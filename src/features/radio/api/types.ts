/** Só os campos da estação que o app usa (a API devolve bem mais). */
export type Station = {
  stationuuid: string;
  name: string;
  /** URL cadastrada; pode ser uma playlist (.pls/.m3u). */
  url: string;
  /** Playlists e redirecionamentos já resolvidos: é essa que toca. */
  url_resolved: string;
  favicon: string;
  countrycode: string;
  state: string;
  /** Separadas por vírgula. */
  tags: string;
  codec: string;
  bitrate: number;
  clickcount: number;
};

/** Estação com lugar no dial. */
export type DialStation = Station & { frequency: number };
