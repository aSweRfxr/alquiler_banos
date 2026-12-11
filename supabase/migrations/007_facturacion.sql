-- Baños Móviles · Etapa 12 · Facturación mensual
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)
--   billed    = suma de los precios de los alquileres que INICIAN en el mes
--   collected = pagos recibidos en el mes (aunque sean de alquileres de meses anteriores)
--   pending   = lo que todavía se debe de los alquileres que iniciaron en ese mes

create or replace view public.monthly_billing with (security_invoker = true) as
with fact as (
  select r.owner_id,
         date_trunc('month', r.start_date::timestamp)::date as mes,
         sum(r.total_price) as billed,
         count(*)::int as rentals,
         sum(coalesce(l.q, 0))::int as bathrooms,
         sum(r.total_price - coalesce(p.pagado, 0)) as pending
  from public.rentals r
  left join lateral (select sum(qty_rented) as q from public.rental_locations where rental_id = r.id) l on true
  left join lateral (select sum(amount) as pagado from public.payments where rental_id = r.id) p on true
  group by 1, 2
), cob as (
  select owner_id, date_trunc('month', paid_on::timestamp)::date as mes, sum(amount) as collected
  from public.payments
  group by 1, 2
)
select coalesce(f.owner_id, c.owner_id) as owner_id,
       coalesce(f.mes, c.mes) as month,
       coalesce(f.billed, 0) as billed,
       coalesce(f.rentals, 0) as rentals,
       coalesce(f.bathrooms, 0) as bathrooms,
       coalesce(c.collected, 0) as collected,
       coalesce(f.pending, 0) as pending
from fact f
full join cob c on c.owner_id = f.owner_id and c.mes = f.mes;

grant select on public.monthly_billing to authenticated;
revoke all on public.monthly_billing from anon;
