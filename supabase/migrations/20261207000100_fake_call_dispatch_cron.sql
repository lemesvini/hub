-- URL do projeto e chave publishable no Vault (padrão do guia "Scheduling Edge Functions").
-- A chave publishable é pública (vai no app); fica no Vault só para não espalhar no SQL.
select vault.create_secret('https://xwsljxpqlpljhcxcykjy.supabase.co', 'project_url');
select vault.create_secret('sb_publishable_wB38r-1OCnFtGV5UmpwhOA_KnnS_nuO', 'publishable_key');

-- A cada 5 s, mas só chama a função se houver chamada vencida: sem a guarda seriam
-- ~518 mil invocações/mês, acima das 500 mil do plano gratuito.
select cron.schedule('fake-call-dispatch', '5 seconds', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/send-fake-calls',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key')
    ),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.fake_calls where fire_at <= now() and sent_at is null)
$$);
