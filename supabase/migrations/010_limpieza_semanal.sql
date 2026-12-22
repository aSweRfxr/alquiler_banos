-- Baños Móviles · Etapa 16 · Limpieza cada 7 días + calendario semanal de mantenimiento
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)
-- Ejecutar DESPUÉS de 009_horario_y_observaciones.sql.

-- ===== 1) Frecuencia semanal: cada 7 días desde el inicio (mismo día de la semana) =====
-- Alquiler de 10 días o más. La fecha de fin es el retiro y no cuenta como limpieza.
-- Se conservan las limpiezas agregadas a mano y las ya hechas.
create or replace function public.sync_cleanings(p_rental_id uuid)
returns void language plpgsql set search_path = public as $$
declare r rentals; d date;
begin
  select * into r from rentals where id = p_rental_id;
  if not found or r.status <> 'activo' then return; end if;
  delete from rental_cleanings where rental_id = p_rental_id and done_on is null and not manual;
  if r.end_date - r.start_date >= 10 then
    d := r.start_date + 7;
    while d < r.end_date loop
      if not exists (select 1 from cleaning_skips where rental_id = p_rental_id and due_date = d) then
        insert into rental_cleanings (owner_id, rental_id, due_date) values (r.owner_id, r.id, d)
        on conflict (rental_id, due_date) do nothing;
      end if;
      d := d + 7;
    end loop;
  end if;
end $$;

-- Pasar los alquileres activos al nuevo calendario semanal.
-- Las fechas eliminadas antes eran del calendario viejo (cada 6 días): se reinician.
delete from public.cleaning_skips;
select public.sync_cleanings(id) from public.rentals where status = 'activo';
-- Las fechas del nuevo calendario anteriores a hoy se dan por cumplidas, para no llenar el mantenimiento de atrasadas.
update public.rental_cleanings set done_on = due_date
where done_on is null and not manual
  and due_date < (now() at time zone 'America/Argentina/Buenos_Aires')::date;

-- ===== 2) Calendario de limpiezas (una fila por limpieza de alquileres activos) =====
create or replace view public.cleaning_calendar with (security_invoker = true) as
select
  k.id as cleaning_id, k.rental_id, k.owner_id, k.due_date, k.done_on, k.manual,
  r.order_no, c.full_name, c.phone,
  coalesce(l.on_site, 0)::int as on_site,
  coalesce(l.locs, '[]'::json) as locations
from public.rental_cleanings k
join public.rentals r on r.id = k.rental_id
join public.clients c on c.id = r.client_id
left join lateral (
  select sum(ll.qty_rented - ll.qty_picked_up) as on_site,
         json_agg(json_build_object('address', ll.address, 'qty', ll.qty_rented - ll.qty_picked_up)
                  order by ll.position, ll.id) filter (where ll.qty_rented > ll.qty_picked_up) as locs
  from public.rental_locations ll where ll.rental_id = r.id
) l on true
where r.status = 'activo' and coalesce(l.on_site, 0) > 0;

grant select on public.cleaning_calendar to authenticated;
revoke all on public.cleaning_calendar from anon;
