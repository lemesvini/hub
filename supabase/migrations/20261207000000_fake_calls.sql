-- Chamadas falsas agendadas. Só as Edge Functions acessam (RLS ligado, sem policies).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table public.fake_calls (
  id uuid primary key default gen_random_uuid(),
  voip_token text not null,
  apns_env text not null check (apns_env in ('sandbox', 'production')),
  fire_at timestamptz not null,
  -- Cópia do contato padrão (FakeCaller), devolvida dentro do push.
  caller jsonb not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.fake_calls enable row level security;

-- O cron e o send-fake-calls só procuram linhas pendentes.
create index fake_calls_pending_idx on public.fake_calls (fire_at) where sent_at is null;
