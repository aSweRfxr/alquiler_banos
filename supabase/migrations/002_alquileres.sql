-- Baños Móviles · Etapa 3 · Alquileres, pagos y retiros
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Ejecutar UNA sola vez.)

-- ===== Vista resumen de alquileres (todo calculado, nada duplicado) =====
create view public.rental_summary with (security_invoker = true) as
select
  r.id, r.owner_id, r.client_id, c.full_name, c.phone, c.address_note,
  r.start_date, r.end_date, r.total_price, r.status, r.created_at,
  coalesce(p.paid, 0) as paid,
  r.total_price - coalesce(p.paid, 0) as balance,
  coalesce(l.on_site, 0)::int as on_site,
  coalesce(l.total_qty, 0)::int as total_qty,
  (r.end_date - (now() at time zone 'America/Argentina/Buenos_Aires')::date) as days_left,
  coalesce(l.locs, '[]'::json) as locations,
  coalesce(p.pays, '[]'::json) as payments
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

-- ===== Crear alquiler (cliente nuevo o existente) =====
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
      raise exception 'Cada ubicación necesita dirección y al menos 1 baño.'; end if;
    v_total := v_total + (x->>'qty')::int;
  end loop;

  perform 1 from settings where owner_id = auth.uid() for update;  -- evita carreras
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
  end if;

  insert into rentals (client_id, start_date, end_date, total_price)
  values (v_client, p_start, p_end, p_price) returning id into v_rental;

  for x in select e from jsonb_array_elements(p_locations) e loop
    i := i + 1;
    insert into rental_locations (rental_id, address, qty_rented, position)
    values (v_rental, trim(x->>'address'), (x->>'qty')::int, i);
  end loop;

  if coalesce(p_paid, 0) > 0 then
    insert into payments (rental_id, amount, paid_on) values (v_rental, p_paid, p_start);
  end if;
  return v_rental;
end $$;

-- ===== Pagos =====
create or replace function public.register_payment(p_rental_id uuid, p_amount numeric, p_paid_on date)
returns void language plpgsql set search_path = public as $$
declare v_price numeric; v_paid numeric;
begin
  select total_price into v_price from rentals where id = p_rental_id for update;
  if v_price is null then raise exception 'Alquiler no encontrado.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'El importe debe ser mayor a 0.'; end if;
  select coalesce(sum(amount), 0) into v_paid from payments where rental_id = p_rental_id;
  if p_amount > v_price - v_paid then
    raise exception 'El pago supera el saldo pendiente (%).', v_price - v_paid; end if;
  insert into payments (rental_id, amount, paid_on) values (p_rental_id, p_amount, coalesce(p_paid_on, current_date));
end $$;

create or replace function public.mark_paid(p_rental_id uuid)
returns void language plpgsql set search_path = public as $$
declare v_price numeric; v_paid numeric;
begin
  select total_price into v_price from rentals where id = p_rental_id for update;
  if v_price is null then raise exception 'Alquiler no encontrado.'; end if;
  select coalesce(sum(amount), 0) into v_paid from payments where rental_id = p_rental_id;
  if v_price - v_paid > 0 then
    insert into payments (rental_id, amount, paid_on, note)
    values (p_rental_id, v_price - v_paid, current_date, 'Saldo cancelado');
  end if;
end $$;

create or replace function public.update_payment(p_payment_id uuid, p_amount numeric, p_paid_on date)
returns void language plpgsql set search_path = public as $$
declare v_rental uuid; v_old numeric; v_price numeric; v_paid numeric;
begin
  select rental_id, amount into v_rental, v_old from payments where id = p_payment_id;
  if v_rental is null then raise exception 'Pago no encontrado.'; end if;
  select total_price into v_price from rentals where id = v_rental for update;
  if p_amount is null or p_amount <= 0 then raise exception 'El importe debe ser mayor a 0.'; end if;
  select coalesce(sum(amount), 0) into v_paid from payments where rental_id = v_rental;
  if v_paid - v_old + p_amount > v_price then
    raise exception 'Los pagos no pueden superar el precio total.'; end if;
  update payments set amount = p_amount, paid_on = coalesce(p_paid_on, current_date) where id = p_payment_id;
end $$;

create or replace function public.delete_payment(p_payment_id uuid)
returns void language plpgsql set search_path = public as $$
begin
  delete from payments where id = p_payment_id;
  if not found then raise exception 'Pago no encontrado.'; end if;
end $$;

-- ===== Modificar alquiler y datos del cliente =====
create or replace function public.update_rental(
  p_rental_id uuid, p_full_name text, p_phone text, p_address_note text,
  p_start date, p_end date, p_price numeric)
returns void language plpgsql set search_path = public as $$
declare v_client uuid; v_paid numeric;
begin
  select client_id into v_client from rentals where id = p_rental_id for update;
  if v_client is null then raise exception 'Alquiler no encontrado.'; end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'La fecha de fin no puede ser anterior al inicio.'; end if;
  if p_price is null or p_price <= 0 then raise exception 'El precio total debe ser mayor a 0.'; end if;
  if length(trim(coalesce(p_full_name, ''))) = 0 or length(trim(coalesce(p_phone, ''))) = 0 then
    raise exception 'Completá nombre y teléfono.'; end if;
  select coalesce(sum(amount), 0) into v_paid from payments where rental_id = p_rental_id;
  if p_price < v_paid then
    raise exception 'El precio no puede ser menor a lo ya pagado (%).', v_paid; end if;
  update clients set full_name = trim(p_full_name), phone = trim(p_phone),
         address_note = nullif(trim(coalesce(p_address_note, '')), '') where id = v_client;
  update rentals set start_date = p_start, end_date = p_end, total_price = p_price where id = p_rental_id;
end $$;

-- ===== Retiros totales o parciales por ubicación =====
create or replace function public.register_pickup(p_rental_id uuid, p_items jsonb, p_date date default current_date)
returns void language plpgsql set search_path = public as $$
declare it jsonb; v_loc public.rental_locations; v_qty int; v_any boolean := false;
begin
  perform 1 from rentals where id = p_rental_id and status = 'activo' for update;
  if not found then raise exception 'El alquiler no está activo.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Datos de retiro inválidos.'; end if;

  for it in select e from jsonb_array_elements(p_items) e loop
    v_qty := coalesce((it->>'qty')::int, 0);
    if v_qty <= 0 then continue; end if;
    select * into v_loc from rental_locations
      where id = (it->>'location_id')::uuid and rental_id = p_rental_id for update;
    if not found then raise exception 'Ubicación inválida.'; end if;
    if v_qty > v_loc.qty_rented - v_loc.qty_picked_up then
      raise exception 'No podés retirar % baños de "%": quedan %.',
        v_qty, v_loc.address, v_loc.qty_rented - v_loc.qty_picked_up; end if;
    update rental_locations set qty_picked_up = qty_picked_up + v_qty where id = v_loc.id;
    insert into pickups (rental_location_id, qty, picked_up_on) values (v_loc.id, v_qty, coalesce(p_date, current_date));
    v_any := true;
  end loop;

  if not v_any then raise exception 'Indicá al menos un baño retirado.'; end if;
  if not exists (select 1 from rental_locations where rental_id = p_rental_id and qty_picked_up < qty_rented) then
    update rentals set status = 'finalizado' where id = p_rental_id;
  end if;
end $$;

-- ===== Permisos =====
grant select on public.rental_summary, public.inventory to authenticated;
revoke all on public.rental_summary, public.inventory from anon;
grant select, insert, update, delete on
  public.settings, public.clients, public.rentals, public.rental_locations,
  public.payments, public.pickups, public.push_subscriptions to authenticated;

revoke all on function public.create_rental(uuid,text,text,text,date,date,numeric,numeric,jsonb) from public, anon;
revoke all on function public.register_payment(uuid,numeric,date) from public, anon;
revoke all on function public.mark_paid(uuid) from public, anon;
revoke all on function public.update_payment(uuid,numeric,date) from public, anon;
revoke all on function public.delete_payment(uuid) from public, anon;
revoke all on function public.update_rental(uuid,text,text,text,date,date,numeric) from public, anon;
revoke all on function public.register_pickup(uuid,jsonb,date) from public, anon;
grant execute on function public.create_rental(uuid,text,text,text,date,date,numeric,numeric,jsonb) to authenticated;
grant execute on function public.register_payment(uuid,numeric,date) to authenticated;
grant execute on function public.mark_paid(uuid) to authenticated;
grant execute on function public.update_payment(uuid,numeric,date) to authenticated;
grant execute on function public.delete_payment(uuid) to authenticated;
grant execute on function public.update_rental(uuid,text,text,text,date,date,numeric) to authenticated;
grant execute on function public.register_pickup(uuid,jsonb,date) to authenticated;
