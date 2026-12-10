-- Baños Móviles · Etapa 6 · Calendario de limpiezas visible en la ficha
-- Pegar completo en Supabase > SQL Editor > New query > Run. (Se puede ejecutar más de una vez.)

-- Los alquileres cerrados (retirados) conservan su registro: limpiezas hechas y no realizadas.
create or replace function public.sync_cleanings(p_rental_id uuid)
returns void language plpgsql set search_path = public as $$
declare r rentals; d date;
begin
  select * into r from rentals where id = p_rental_id;
  if not found or r.status <> 'activo' then return; end if;
  delete from rental_cleanings where rental_id = p_rental_id and done_on is null;
  if r.end_date - r.start_date >= 10 then
    d := r.start_date + 6;
    while d < r.end_date loop
      insert into rental_cleanings (owner_id, rental_id, due_date) values (r.owner_id, r.id, d)
      on conflict (rental_id, due_date) do nothing;
      d := d + 6;
    end loop;
  end if;
end $$;

-- Deshacer una limpieza marcada por error (solo en alquileres activos).
create or replace function public.undo_cleaning(p_cleaning_id uuid)
returns void language plpgsql set search_path = public as $$
begin
  update rental_cleanings k set done_on = null
  where k.id = p_cleaning_id and k.done_on is not null
    and exists (select 1 from rentals r where r.id = k.rental_id and r.status = 'activo');
  if not found then raise exception 'No se puede deshacer esta limpieza.'; end if;
end $$;

revoke all on function public.undo_cleaning(uuid) from public, anon;
grant execute on function public.undo_cleaning(uuid) to authenticated;
