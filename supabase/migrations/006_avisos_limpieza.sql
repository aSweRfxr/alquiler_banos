-- Baños Móviles · Etapa 7 · Aviso de limpieza también el día anterior
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)

alter table public.cleaning_notification_log add column if not exists event_type text not null default 'hoy';
alter table public.cleaning_notification_log drop constraint if exists cleaning_notification_log_pkey;
alter table public.cleaning_notification_log add primary key (cleaning_id, event_type);
