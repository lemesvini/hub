// Cancela uma chamada falsa que ainda não foi enviada. Corpo: { id } → { cancelled }.
// O id (uuid) funciona como chave de cancelamento.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });

  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }
  if (typeof id !== "string" || !UUID.test(id)) {
    return Response.json({ error: "id inválido" }, { status: 400 });
  }

  const rows = await sql`delete from fake_calls where id = ${id} and sent_at is null returning id`;
  return Response.json({ cancelled: rows.length > 0 });
});
