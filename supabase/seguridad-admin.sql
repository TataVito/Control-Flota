-- Control de Flota · Seguridad de Administración
-- Pegar completo en Supabase → SQL Editor → Run.
-- ANTES: crear el usuario admin@controlflota.cl en Authentication → Users → Add user
--        (con «Auto Confirm User» marcado) y publicar la versión nueva de la app.
--
-- Resultado:
--   · Cualquiera (choferes, sin clave): ve todo, registra viajes, cierra viajes abiertos
--     (solo km_llegada, hora_llegada, observaciones) y sube el km actual del vehículo.
--   · Solo el administrador: crea/edita/borra vehículos, choferes y viajes.
--   · El km actual de un vehículo nunca baja, salvo que lo cambie el administrador.

begin;

-- 1. Quién es administrador
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;   -- sin políticas: nadie la lee desde la app
revoke all on public.admins from anon, authenticated;

insert into public.admins (user_id)
select id from auth.users where email = 'admin@controlflota.cl'
on conflict do nothing;

do $$ begin
  if not exists (select 1 from public.admins) then
    raise exception 'No existe el usuario admin@controlflota.cl. Créalo primero en Authentication → Users.';
  end if;
end $$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- 2. Borrar las políticas actuales (abiertas) de las 3 tablas
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('viajes','vehiculos','choferes')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;

alter table public.viajes    enable row level security;
alter table public.vehiculos enable row level security;
alter table public.choferes  enable row level security;

-- 3. Lectura para todos
create policy leer on public.viajes    for select using (true);
create policy leer on public.vehiculos for select using (true);
create policy leer on public.choferes  for select using (true);

-- 4. Administrador: todo
create policy admin_todo on public.viajes    for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_todo on public.vehiculos for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_todo on public.choferes  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- 5. Choferes (sin clave)
create policy registrar_viaje on public.viajes for insert to anon with check (true);

create policy cerrar_viaje on public.viajes for update to anon
  using (km_llegada is null) with check (true);
revoke update on public.viajes from anon;
grant  update (km_llegada, hora_llegada, observaciones) on public.viajes to anon;

create policy subir_km on public.vehiculos for update to anon using (true) with check (true);
revoke update on public.vehiculos from anon;
grant  update (km_actuales) on public.vehiculos to anon;

revoke insert on public.vehiculos, public.choferes from anon;
revoke update on public.choferes from anon;
revoke delete on public.viajes, public.vehiculos, public.choferes from anon;

-- 6. El km actual nunca baja (salvo el administrador)
create or replace function public.km_no_baja() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.km_actuales < old.km_actuales and not public.es_admin() then
    new.km_actuales := old.km_actuales;
  end if;
  return new;
end $$;

drop trigger if exists km_no_baja on public.vehiculos;
create trigger km_no_baja before update of km_actuales on public.vehiculos
  for each row execute function public.km_no_baja();

commit;

-- Comprobación: debe listar 3 tablas × leer/admin_todo + registrar_viaje, cerrar_viaje, subir_km
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename in ('viajes','vehiculos','choferes')
order by tablename, policyname;
