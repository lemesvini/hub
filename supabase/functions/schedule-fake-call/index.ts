// Agenda uma chamada falsa. Corpo: { voipToken, apnsEnv, fireAt, caller } → { id }.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false });

const MAX_AHEAD_MS = 24 * 60 * 60 * 1000;

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : undefined;
}

/** Copia só os campos conhecidos do FakeCaller. */
function parseCaller(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const name = text(c.name, 100);
  if (!name) return null;
  return {
    id: text(c.id, 100) ?? "",
    name,
    phone: text(c.phone, 32),
    ringtone: text(c.ringtone, 100),
    video: c.video === true,
    voiceFile: text(c.voiceFile, 100),
  };
}

function bad(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("JSON inválido");
  }

  const voipToken = typeof body.voipToken === "string" ? body.voipToken : "";
  if (!/^[0-9a-f]{32,200}$/i.test(voipToken)) return bad("voipToken inválido");

  const apnsEnv = body.apnsEnv;
  if (apnsEnv !== "sandbox" && apnsEnv !== "production") return bad("apnsEnv inválido");

  const fireAt = new Date(typeof body.fireAt === "string" ? body.fireAt : NaN);
  const now = Date.now();
  if (Number.isNaN(fireAt.getTime()) || fireAt.getTime() < now - 60_000 || fireAt.getTime() > now + MAX_AHEAD_MS) {
    return bad("fireAt inválido");
  }

  const caller = parseCaller(body.caller);
  if (!caller) return bad("caller inválido");

  const [row] = await sql<{ id: string }[]>`
    insert into fake_calls (voip_token, apns_env, fire_at, caller)
    values (${voipToken}, ${apnsEnv}, ${fireAt}, ${sql.json(caller)})
    returning id
  `;
  return Response.json({ id: row.id });
});
