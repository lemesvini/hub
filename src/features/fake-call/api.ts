import type { FakeCaller } from "./types";

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

// Build de debug assina com o perfil de desenvolvimento → APNs sandbox.
// Release (TestFlight, App Store, OTA de produção) → APNs de produção.
const APNS_ENV = __DEV__ ? "sandbox" : "production";

const TIMEOUT_MS = 10_000;

async function post<T>(fn: string, body: unknown): Promise<T> {
  if (!URL || !KEY) {
    throw new Error("Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_KEY no .env.local.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${URL}/functions/v1/${fn}`, {
      method: "POST",
      headers: { apikey: KEY, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`O servidor respondeu ${res.status}.`);
    return (await res.json()) as T;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("O servidor não respondeu a tempo.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function scheduleCall(voipToken: string, fireAt: number, caller: FakeCaller) {
  return post<{ id: string }>("schedule-fake-call", {
    voipToken,
    apnsEnv: APNS_ENV,
    fireAt: new Date(fireAt).toISOString(),
    caller,
  });
}

export function cancelCall(id: string) {
  return post<{ cancelled: boolean }>("cancel-fake-call", { id });
}
