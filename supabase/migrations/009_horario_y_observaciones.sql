-- Baños Móviles · Etapa 15 · Avisos a las 7:00, editar ubicaciones y observaciones
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)

-- ===== 1) Avisos a las 7:00 de Argentina (= 10:00 UTC; Argentina no usa horario de verano) =====
-- Cambia solo el horario: conserva tu clave secreta y el resto de la configuración.
do $$
declare v_id bigint;
begin
  select jobid into v_id from cron.job where jobname = 'recordatorios-alquileres';
  if v_id is null then
    raise notice 'No se encontró el aviso diario "recordatorios-alquileres". Revisá que hayas ejecutado el SQL de recordatorios.';
  else
    perform cron.alter_job(v_id, schedule := '0 10 * * *');
  end if;
end $$;

-- ===== 2) Observaciones por alquiler =====
alter table public.rentals add column if not exists notes text;

create or replace function public.update_rental_notes(p_rental_id uuid, p_notes text)
returns void language plpgsql set search_path = public as $$
begin
  if length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Las observaciones no pueden superar los 2000 caracteres.'; end if;
  update rentals set notes = nullif(trim(coalesce(p_notes, '')), '') where id = p_rental_id;
  if not found then raise exception 'Alquiler no encontrado.'; end if;
end $$;

-- ===== 3) Editar dirección y punto GPS de una ubicación ya cargada =====
create or replace function public.update_location(
  p_location_id uuid, p_address text, p_lat double precision, p_lng double precision)
returns void language plpgsql set search_path = public as $$
begin
  if length(trim(coalesce(p_address, ''))) = 0 then
    raise exception 'Ingresá una dirección o marcá un punto GPS.'; end if;
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'El punto GPS es inválido.'; end if;
  update rental_locations set address = trim(p_address), lat = p_lat, lng = p_lng where id = p_location_id;
  if not found then raise exception 'Ubicación no encontrada.'; end if;
end $$;

-- ===== Vista de alquileres: ahora incluye las observaciones =====
create or replace view public.rental_summary with (security_invoker = true) as
select
  r.id, r.owner_id, r.client_id, c.full_name, c.phone, c.address_note,
  r.start_date, r.end_date, r.total_price, r.status, r.created_at,
  coalesce(p.paid, 0) as paid,
  r.total_price - coalesce(p.paid, 0) as balance,
  coalesce(l.on_site, 0)::int as on_site,
  coalesce(l.total_qty, 0)::int as total_qty,
  (r.end_date - (now() at time zone 'America/Argentina/Buenos_Aires')::date) as days_left,
  coalesce(l.locs, '[]'::json) as locations,
  coalesce(p.pays, '[]'::json) as payments,
  r.order_no,
  exists (select 1 from public.rental_cleanings k
          where k.rental_id = r.id and k.done_on is null
            and k.due_date <= (now() at time zone 'America/Argentina/Buenos_Aires')::date) as cleaning_due,
  (select min(k.due_date) from public.rental_cleanings k where k.rental_id = r.id and k.done_on is null) as next_cleaning,
  r.notes
from public.rentals r
join public.clients c on c.id = r.client_id
left join lateral (
  select sum(pp.amount) as paid,
         json_agg(json_build_object('id', pp.id, 'amount', pp.amount, 'paid_on', pp.paid_on)
                  order by pp.paid_on, pp.id) as pays
  from public.payments pp where pp.rental_id = r.id
) p on true
left join lateral (
  select sum(ll.qty_rented - ll.qty_picked_up) as on_site,
         sum(ll.qty_rented) as total_qty,
         json_agg(json_build_object('id', ll.id, 'address', ll.address,
                  'qty_rented', ll.qty_rented, 'qty_picked_up', ll.qty_picked_up,
                  'lat', ll.lat, 'lng', ll.lng)
                  order by ll.position, ll.id) as locs
  from public.rental_locations ll where ll.rental_id = r.id
) l on true;

-- ===== Permisos =====
grant select on public.rental_summary to authenticated;
revoke all on function public.update_rental_notes(uuid, text) from public, anon;
revoke all on function public.update_location(uuid, text, double precision, double precision) from public, anon;
grant execute on function public.update_rental_notes(uuid, text) to authenticated;
grant execute on function public.update_location(uuid, text, double precision, double precision) to authenticated;
