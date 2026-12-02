-- Baños Móviles · Etapa 2 · Esquema base, seguridad (RLS) e inventario
-- Pegar completo en Supabase > SQL Editor > New query > Run.

create extension if not exists pgcrypto;

-- ===== Tablas =====
create table public.settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  total_bathrooms int not null default 0 check (total_bathrooms >= 0),
  maintenance_bathrooms int not null default 0 check (maintenance_bathrooms >= 0),
  city text not null default 'San Rafael, Mendoza',
  check (maintenance_bathrooms <= total_bathrooms)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  phone text not null check (length(trim(phone)) > 0),
  address_note text,
  created_at timestamptz not null default now()
);

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id),
  start_date date not null,
  end_date date not null,
  total_price numeric(12,2) not null check (total_price > 0),
  status text not null default 'activo' check (status in ('activo','finalizado')),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.rental_locations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rental_id uuid not null references public.rentals(id) on delete cascade,
  address text not null check (length(trim(address)) > 0),
  qty_rented int not null check (qty_rented > 0),
  qty_picked_up int not null default 0,
  position int not null default 0,
  check (qty_picked_up between 0 and qty_rented)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rental_id uuid not null references public.rentals(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text
);

create table public.pickups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rental_location_id uuid not null references public.rental_locations(id) on delete cascade,
  qty int not null check (qty > 0),
  picked_up_on date not null default current_date
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Evita notificaciones duplicadas. Solo la escribe el servidor (sin políticas para el cliente).
create table public.notification_log (
  rental_id uuid not null references public.rentals(id) on delete cascade,
  event_type text not null check (event_type in ('dias_2','dias_1','hoy')),
  sent_at timestamptz not null default now(),
  primary key (rental_id, event_type)
);

create index on public.rentals (status, end_date);
create index on public.rental_locations (rental_id);
create index on public.payments (rental_id);

-- ===== Seguridad (RLS): cada fila solo es visible para su dueño =====
do $$
declare t text;
begin
  foreach t in array array['settings','clients','rentals','rental_locations','payments','pickups','push_subscriptions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dueño" on public.%I for all to authenticated
         using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

alter table public.notification_log enable row level security;

-- ===== Inventario (se calcula, nunca se guarda duplicado) =====
create view public.inventory with (security_invoker = true) as
select
  s.owner_id,
  s.total_bathrooms as total,
  s.maintenance_bathrooms as maintenance,
  coalesce(r.rented, 0)::int as rented,
  (s.total_bathrooms - s.maintenance_bathrooms - coalesce(r.rented, 0))::int as available
from public.settings s
left join lateral (
  select sum(l.qty_rented - l.qty_picked_up) as rented
  from public.rental_locations l
  join public.rentals x on x.id = l.rental_id
  where x.owner_id = s.owner_id and x.status = 'activo'
) r on true;

-- ===== Modificar total y mantenimiento con validaciones =====
create or replace function public.set_inventory(p_total int, p_maint int)
returns void language plpgsql security invoker set search_path = public as $$
declare v_rented int;
begin
  if p_total is null or p_maint is null or p_total < 0 or p_maint < 0 then
    raise exception 'Los valores no pueden ser negativos.';
  end if;
  if p_maint > p_total then
    raise exception 'Los baños en mantenimiento no pueden superar el total.';
  end if;
  select coalesce(sum(l.qty_rented - l.qty_picked_up), 0) into v_rented
  from rental_locations l join rentals r on r.id = l.rental_id
  where r.status = 'activo';
  if p_total - p_maint < v_rented then
    raise exception 'Hay % baños alquilados: el total menos mantenimiento no puede ser menor.', v_rented;
  end if;
  insert into settings (total_bathrooms, maintenance_bathrooms)
  values (p_total, p_maint)
  on conflict (owner_id) do update
    set total_bathrooms = excluded.total_bathrooms,
        maintenance_bathrooms = excluded.maintenance_bathrooms;
end $$;

revoke all on function public.set_inventory(int, int) from public, anon;
grant execute on function public.set_inventory(int, int) to authenticated;
