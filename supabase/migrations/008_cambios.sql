-- Baños Móviles · Etapa 13 · Limpiezas editables, eliminar clientes y ubicación GPS
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)

-- ===================== 1) Limpiezas: agregar y eliminar =====================
alter table public.rental_cleanings add column if not exists manual boolean not null default false;

-- Fechas automáticas que el usuario eliminó: se recuerdan para que no se vuelvan a generar.
create table if not exists public.cleaning_skips (
  rental_id uuid not null references public.rentals(id) on delete cascade,
  due_date date not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (rental_id, due_date)
);
alter table public.cleaning_skips enable row level security;
drop policy if exists "dueño" on public.cleaning_skips;
create policy "dueño" on public.cleaning_skips for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.cleaning_skips to authenticated;

-- El recálculo automático conserva las limpiezas agregadas a mano y respeta las eliminadas.
create or replace function public.sync_cleanings(p_rental_id uuid)
returns void language plpgsql set search_path = public as $$
declare r rentals; d date;
begin
  select * into r from rentals where id = p_rental_id;
  if not found or r.status <> 'activo' then return; end if;
  delete from rental_cleanings where rental_id = p_rental_id and done_on is null and not manual;
  if r.end_date - r.start_date >= 10 then
    d := r.start_date + 6;
    while d < r.end_date loop
      if not exists (select 1 from cleaning_skips where rental_id = p_rental_id and due_date = d) then
        insert into rental_cleanings (owner_id, rental_id, due_date) values (r.owner_id, r.id, d)
        on conflict (rental_id, due_date) do nothing;
      end if;
      d := d + 6;
    end loop;
  end if;
end $$;

create or replace function public.add_cleaning(p_rental_id uuid, p_date date)
returns void language plpgsql set search_path = public as $$
declare r rentals; v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into r from rentals where id = p_rental_id for update;
  if not found or r.status <> 'activo' then raise exception 'El alquiler no está activo.'; end if;
  if p_date is null then raise exception 'Elegí la fecha de la limpieza.'; end if;
  if p_date < r.start_date or p_date >= r.end_date then
    raise exception 'La limpieza debe estar entre el inicio y el día anterior al retiro.'; end if;
  if p_date < v_today then raise exception 'La fecha no puede ser anterior a hoy.'; end if;
  if exists (select 1 from rental_cleanings where rental_id = p_rental_id and due_date = p_date) then
    raise exception 'Ya hay una limpieza ese día.'; end if;
  delete from cleaning_skips where rental_id = p_rental_id and due_date = p_date;
  insert into rental_cleanings (owner_id, rental_id, due_date, manual) values (r.owner_id, p_rental_id, p_date, true);
end $$;

create or replace function public.delete_cleaning(p_cleaning_id uuid)
returns void language plpgsql set search_path = public as $$
declare k rental_cleanings;
begin
  select * into k from rental_cleanings where id = p_cleaning_id;
  if not found then raise exception 'Limpieza no encontrada.'; end if;
  if k.done_on is not null then
    raise exception 'No se puede eliminar una limpieza ya hecha. Usá "Deshacer" primero.'; end if;
  if not exists (select 1 from rentals where id = k.rental_id and status = 'activo') then
    raise exception 'El alquiler no está activo.'; end if;
  if not k.manual then
    insert into cleaning_skips (owner_id, rental_id, due_date) values (k.owner_id, k.rental_id, k.due_date)
    on conflict do nothing;
  end if;
  delete from rental_cleanings where id = p_cleaning_id;
end $$;

-- ===================== 2) Eliminar clientes =====================
alter table public.clients add column if not exists archived boolean not null default false;

-- Sin alquileres: se borra. Con historial: se saca de la lista pero el historial y la facturación se conservan.
create or replace function public.delete_client(p_client_id uuid)
returns void language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from clients where id = p_client_id) then
    raise exception 'Cliente no encontrado.'; end if;
  if exists (select 1 from rentals where client_id = p_client_id and status = 'activo') then
    raise exception 'Este cliente tiene alquileres activos: primero registrá el retiro de los baños.'; end if;
  if exists (select 1 from rentals where client_id = p_client_id) then
    update clients set archived = true where id = p_client_id;
  else
    delete from clients where id = p_client_id;
  end if;
end $$;

-- ===================== 3) Ubicación GPS en cada dirección =====================
alter table public.rental_locations add column if not exists lat double precision;
alter table public.rental_locations add column if not exists lng double precision;
alter table public.rental_locations drop constraint if exists rental_locations_geo_check;
alter table public.rental_locations add constraint rental_locations_geo_check
  check ((lat is null and lng is null) or (lat between -90 and 90 and lng between -180 and 180));

create or replace function public.create_rental(
  p_client_id uuid, p_full_name text, p_phone text, p_address_note text,
  p_start date, p_end date, p_price numeric, p_paid numeric, p_locations jsonb)
returns uuid language plpgsql set search_path = public as $$
declare
  v_client uuid := p_client_id; v_rental uuid; v_total int := 0; v_avail int; x jsonb; i int := 0;
begin
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'La fecha de fin no puede ser anterior al inicio.'; end if;
  if p_price is null or p_price <= 0 then
    raise exception 'El precio total debe ser mayor a 0.'; end if;
  if coalesce(p_paid, 0) < 0 or coalesce(p_paid, 0) > p_price then
    raise exception 'El dinero entregado no puede superar el precio total.'; end if;
  if p_locations is null or jsonb_typeof(p_locations) <> 'array' or jsonb_array_length(p_locations) = 0 then
    raise exception 'Agregá al menos una ubicación.'; end if;

  for x in select e from jsonb_array_elements(p_locations) e loop
    if length(trim(coalesce(x->>'address', ''))) = 0 or coalesce((x->>'qty')::int, 0) < 1 then
      raise exception 'Cada ubicación necesita dirección (o punto GPS) y al menos 1 baño.'; end if;
    v_total := v_total + (x->>'qty')::int;
  end loop;

  perform 1 from settings where owner_id = auth.uid() for update;
  select available into v_avail from inventory;
  if v_avail is null then
    raise exception 'Primero configurá el total de baños en Ajustes.'; end if;
  if v_total > v_avail then
    raise exception 'Pedís % baños y solo hay % disponibles.', v_total, v_avail; end if;

  if v_client is null then
    if length(trim(coalesce(p_full_name, ''))) = 0 or length(trim(coalesce(p_phone, ''))) = 0 then
      raise exception 'Completá nombre y teléfono.'; end if;
    insert into clients (full_name, phone, address_note)
    values (trim(p_full_name), trim(p_phone), nullif(trim(coalesce(p_address_note, '')), ''))
    returning id into v_client;
  elsif not exists (select 1 from clients where id = v_client) then
    raise exception 'Cliente no encontrado.';
  else
    update clients set archived = false where id = v_client and archived;
  end if;

  insert into rentals (client_id, start_date, end_date, total_price)
  values (v_client, p_start, p_end, p_price) returning id into v_rental;

  for x in select e from jsonb_array_elements(p_locations) e loop
    i := i + 1;
    insert into rental_locations (rental_id, address, qty_rented, position, lat, lng)
    values (v_rental, trim(x->>'address'), (x->>'qty')::int, i,
            nullif(x->>'lat', '')::double precision, nullif(x->>'lng', '')::double precision);
  end loop;

  if coalesce(p_paid, 0) > 0 then
    insert into payments (rental_id, amount, paid_on) values (v_rental, p_paid, p_start);
  end if;
  return v_rental;
end $$;

-- La vista de alquileres ahora incluye lat/lng de cada ubicación (para la ruta).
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
                  'qty_rented', ll.qty_rented, 'qty_picked_up', ll.qty_picked_up,
                  'lat', ll.lat, 'lng', ll.lng)
                  order by ll.position, ll.id) as locs
  from public.rental_locations ll where ll.rental_id = r.id
) l on true;

-- ===================== Permisos =====================
grant select on public.rental_summary to authenticated;
revoke all on function public.add_cleaning(uuid, date) from public, anon;
revoke all on function public.delete_cleaning(uuid) from public, anon;
revoke all on function public.delete_client(uuid) from public, anon;
grant execute on function public.add_cleaning(uuid, date) to authenticated;
grant execute on function public.delete_cleaning(uuid) to authenticated;
grant execute on function public.delete_client(uuid) to authenticated;
