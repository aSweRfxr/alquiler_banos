-- Baños Móviles · Etapa 4 · Programar los recordatorios diarios (8:00 hora de Argentina = 11:00 UTC)
-- ANTES de ejecutar: reemplazá REEMPLAZAR_POR_TU_CLAVE por la misma clave que cargues
-- como secreto CRON_SECRET en la Edge Function. NO subas este archivo a GitHub con la clave real.

create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.schedule(
  'recordatorios-alquileres',
  '0 11 * * *',
  $$
  select net.http_post(
    url := 'https://rkcunmzuglvlkhswkbqo.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'REEMPLAZAR_POR_TU_CLAVE'),
    body := '{}'::jsonb
  );
  $$
);
