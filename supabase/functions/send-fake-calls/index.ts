// Envia por push VoIP (APNs) as chamadas falsas vencidas.
// Secrets: APNS_KEY (conteúdo do .p8), APNS_KEY_ID, APNS_TEAM_ID, APNS_TOPIC.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3";

type ApnsEnv = "sandbox" | "production";

type FakeCallRow = {
  id: string;
  voip_token: string;
  apns_env: ApnsEnv;
  caller: Record<string, unknown>;
};

const APNS_HOST: Record<ApnsEnv, string> = {
  sandbox: "https://api.sandbox.push.apple.com",
  production: "https://api.push.apple.com",
};

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false });

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`secret ${name} não configurado`);
  return value;
}

function base64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** JWT ES256 da APNs. A assinatura do WebCrypto já sai em r‖s (formato do JWS). */
async function apnsJwt(): Promise<string> {
  const pem = env("APNS_KEY");
  const der = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = base64url(JSON.stringify({ alg: "ES256", kid: env("APNS_KEY_ID") }));
  const claims = base64url(
    JSON.stringify({ iss: env("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) }),
  );
  const input = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(input),
  );
  return `${input}.${base64url(new Uint8Array(signature))}`;
}

async function send(row: FakeCallRow, jwt: string, topic: string) {
  try {
    const res = await fetch(`${APNS_HOST[row.apns_env]}/3/device/${row.voip_token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${jwt}`,
        "apns-push-type": "voip",
        "apns-topic": topic,
        "apns-priority": "10",
        // Sem rede na hora: melhor não tocar do que tocar atrasado.
        "apns-expiration": "0",
        "content-type": "application/json",
      },
      body: JSON.stringify({ caller: row.caller }),
    });
    const body = res.ok ? undefined : await res.text();
    // 410 = token inválido (app desinstalado etc.): só registra.
    if (!res.ok) console.error(`APNs ${res.status} para ${row.id}: ${body}`);
    return { id: row.id, status: res.status, body };
  } catch (error) {
    console.error(`falha ao enviar ${row.id}:`, error);
    return { id: row.id, status: 0, body: String(error) };
  }
}

Deno.serve(async () => {
  // Pega e marca no mesmo passo: nada é enviado duas vezes.
  const rows = await sql<FakeCallRow[]>`
    update fake_calls set sent_at = now()
    where fire_at <= now() and sent_at is null
    returning id, voip_token, apns_env, caller
  `;
  if (rows.length === 0) return Response.json({ sent: 0 });

  const jwt = await apnsJwt();
  const topic = env("APNS_TOPIC");
  const results = await Promise.all(rows.map((row) => send(row, jwt, topic)));
  return Response.json({ sent: results.length, results });
});
