-- Baños Móviles · Etapa 5 · Limpiezas internas + N.º de pedido
-- Pegar completo en Supabase > SQL Editor > New query > Run.
-- Regla: alquiler de 10 días o más (fin - inicio >= 10) => limpieza cada 6 días desde el inicio;
-- la fecha de fin es el retiro y no cuenta como limpieza.

-- ===== N.º de pedido (correlativo por usuario) =====
alter table public.rentals add column if not exists order_no int;
update public.rentals r set order_no = x.n
from (select id, row_number() over (partition by owner_id order by created_at, id) as n from public.rentals) x
where r.id = x.id and r.order_no is null;

create or replace function public.set_order_no() returns trigger language plpgsql set search_path = public as $$
begin
  if new.order_no is null then
    select coalesce(max(order_no), 0) + 1 into new.order_no from rentals where owner_id = new.owner_id;
  end if;
  return new;
end $$;
drop trigger if exists rentals_order_no on public.rentals;
create trigger rentals_order_no before insert on public.rentals for each row execute function public.set_order_no();
alter table public.rentals alter column order_no set not null;
create unique index if not exists rentals_owner_order on public.rentals (owner_id, order_no);

-- ===== Tablas de limpiezas =====
create table if not exists public.rental_cleanings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rental_id uuid not null references public.rentals(id) on delete cascade,
  due_date date not null,
  done_on date,
  unique (rental_id, due_date)
);
create index if not exists rental_cleanings_pend on public.rental_cleanings (rental_id) where done_on is null;
alter table public.rental_cleanings enable row level security;
drop policy if exists "dueño" on public.rental_cleanings;
create policy "dueño" on public.rental_cleanings for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Evita avisos duplicados de limpieza (solo la escribe el servidor).
create table if not exists public.cleaning_notification_log (
  cleaning_id uuid primary key references public.rental_cleanings(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.cleaning_notification_log enable row level security;

-- ===== Generación automática de limpiezas =====
create or replace function public.sync_cleanings(p_rental_id uuid)
returns void language plpgsql set search_path = public as $$
declare r rentals; d date;
begin
  select * into r from rentals where id = p_rental_id;
  if not found then return; end if;
  delete from rental_cleanings where rental_id = p_rental_id and done_on is null;
  if r.status = 'activo' and r.end_date - r.start_date >= 10 then
    d := r.start_date + 6;
    while d < r.end_date loop
      insert into rental_cleanings (owner_id, rental_id, due_date) values (r.owner_id, r.id, d)
      on conflict (rental_id, due_date) do nothing;
      d := d + 6;
    end loop;
  end if;
end $$;

create or replace function public.trg_sync_cleanings() returns trigger language plpgsql set search_path = public as $$
begin
  perform public.sync_cleanings(new.id);
  return new;
end $$;
drop trigger if exists rentals_cleanings on public.rentals;
create trigger rentals_cleanings after insert or update of start_date, end_date, status on public.rentals
  for each row execute function public.trg_sync_cleanings();

-- ===== Marcar limpieza hecha (cubre las vencidas; si no hay, la próxima) =====
create or replace function public.complete_cleaning(p_rental_id uuid, p_date date default null)
returns void language plpgsql set search_path = public as $$
declare v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_min date; n int;
begin
  select min(due_date) into v_min from rental_cleanings where rental_id = p_rental_id and done_on is null;
  if v_min is null then raise exception 'No hay limpiezas pendientes en este alquiler.'; end if;
  update rental_cleanings set done_on = coalesce(p_date, v_today)
  where rental_id = p_rental_id and done_on is null and due_date <= greatest(v_today, v_min);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No se pudo registrar la limpieza.'; end if;
end $$;

-- ===== Vistas =====
-- Inventario: los baños con limpieza vencida pasan de "alquilados" a "mantenimiento".
create or replace view public.inventory with (security_invoker = true) as
select
  s.owner_id,
  s.total_bathrooms as total,
  (s.maintenance_bathrooms + coalesce(c.cleaning, 0))::int as maintenance,
  (coalesce(r.on_site, 0) - coalesce(c.cleaning, 0))::int as rented,
  (s.total_bathrooms - s.maintenance_bathrooms - coalesce(r.on_site, 0))::int as available,
  s.maintenance_bathrooms as manual_maintenance,
  coalesce(c.cleaning, 0)::int as cleaning
from public.settings s
left join lateral (
  select sum(l.qty_rented - l.qty_picked_up) as on_site
  from public.rental_locations l join public.rentals x on x.id = l.rental_id
  where x.owner_id = s.owner_id and x.status = 'activo'
) r on true
left join lateral (
  select sum(q.on_site) as cleaning from (
    select (select sum(l.qty_rented - l.qty_picked_up) from public.rental_locations l where l.rental_id = x.id) as on_site
    from public.rentals x
    where x.owner_id = s.owner_id and x.status = 'activo'
      and exists (select 1 from public.rental_cleanings k
                  where k.rental_id = x.id and k.done_on is null
                    and k.due_date <= (now() at time zone 'America/Argentina/Buenos_Aires')::date)
  ) q
) c on true;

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
  (select min(k.due_date) from public.rental_cleanings k where k.rental_id = r.id and k.done_on is null) as next_cleaning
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
                  'qty_rented', ll.qty_rented, 'qty_picked_up', ll.qty_picked_up)
                  order by ll.position, ll.id) as locs
  from public.rental_locations ll where ll.rental_id = r.id
) l on true;

-- Detalle para la pantalla "En mantenimiento": una fila por alquiler con limpieza pendiente.
create or replace view public.cleaning_tasks with (security_invoker = true) as
select
  r.id as rental_id, r.owner_id, r.order_no, c.full_name, c.phone,
  k.next_due,
  ((now() at time zone 'America/Argentina/Buenos_Aires')::date - k.next_due) as days_late,
  k.pending_due::int as pending_due,
  coalesce(l.on_site, 0)::int as on_site,
  coalesce(l.locs, '[]'::json) as locations
from public.rentals r
join public.clients c on c.id = r.client_id
join lateral (
  select min(due_date) as next_due,
         count(*) filter (where due_date <= (now() at time zone 'America/Argentina/Buenos_Aires')::date) as pending_due
  from public.rental_cleanings where rental_id = r.id and done_on is null
) k on k.next_due is not null
left join lateral (
  select sum(ll.qty_rented - ll.qty_picked_up) as on_site,
         json_agg(json_build_object('address', ll.address, 'qty', ll.qty_rented - ll.qty_picked_up)
                  order by ll.position, ll.id) filter (where ll.qty_rented > ll.qty_picked_up) as locs
  from public.rental_locations ll where ll.rental_id = r.id
) l on true
where r.status = 'activo' and coalesce(l.on_site, 0) > 0;

-- ===== Alquileres ya cargados: generar limpiezas desde hoy en adelante =====
select public.sync_cleanings(id) from public.rentals where status = 'activo';
update public.rental_cleanings set done_on = due_date
where done_on is null and due_date < (now() at time zone 'America/Argentina/Buenos_Aires')::date;

-- ===== Permisos =====
grant select on public.cleaning_tasks, public.inventory, public.rental_summary to authenticated;
revoke all on public.cleaning_tasks from anon;
grant select, insert, update, delete on public.rental_cleanings to authenticated;
revoke all on function public.sync_cleanings(uuid) from public, anon;
revoke all on function public.complete_cleaning(uuid, date) from public, anon;
grant execute on function public.sync_cleanings(uuid) to authenticated;
grant execute on function public.complete_cleaning(uuid, date) to authenticated;
