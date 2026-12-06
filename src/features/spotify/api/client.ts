import { getAccessToken } from "../auth/session-store";
import { API_BASE } from "../config";

/** Erro da Web API. `reason` vem do Spotify (ex.: PREMIUM_REQUIRED, NO_ACTIVE_DEVICE). */
export class SpotifyApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly reason?: string,
    /** Só no 429: quanto esperar antes da próxima chamada. */
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | undefined>;

type RequestOptions = {
  method?: "GET" | "PUT" | "POST";
  query?: Query;
  body?: unknown;
};

/**
 * Chamada autenticada à Web API. Devolve null quando não há corpo (204 é a
 * resposta normal dos comandos, e do GET /me/player quando nada está ativo).
 * Num 401, renova o token e tenta mais uma vez.
 */
export async function spotifyFetch<T>(path: string, options: RequestOptions = {}): Promise<T | null> {
  let response = await send(path, options, await getAccessToken());
  if (response.status === 401) {
    response = await send(path, options, await getAccessToken({ force: true }));
  }

  if (!response.ok) throw await toError(response);

  // Alguns comandos respondem 200/202 com corpo vazio ou que não é JSON.
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function send(path: string, { method = "GET", query, body }: RequestOptions, token: string) {
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return fetch(url.toString(), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function toError(response: Response) {
  let message = `Spotify respondeu ${response.status}`;
  let reason: string | undefined;
  try {
    const json = (await response.json()) as { error?: { message?: string; reason?: string } };
    message = json.error?.message ?? message;
    reason = json.error?.reason;
  } catch {
    // corpo vazio ou não-JSON: fica a mensagem genérica
  }
  const retryAfter = Number(response.headers.get("Retry-After"));
  return new SpotifyApiError(
    response.status,
    message,
    reason,
    response.status === 429 ? (Number.isFinite(retryAfter) ? retryAfter : 5) * 1000 : undefined,
  );
}
