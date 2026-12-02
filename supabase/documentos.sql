-- Control de Flota · Documentos de vehículos
-- Pegar completo en Supabase → SQL Editor → Run (después de seguridad-admin.sql).
--
-- Crea:
--   · Tabla vehiculo_documentos (tipo, vencimiento, archivo, notas por patente).
--   · Bucket privado «documentos-vehiculos» para los PDF y fotos (máx. 10 MB c/u).
-- Permisos: todos ven los documentos (choferes incluidos, para mostrarlos en un control);
--           solo el administrador sube, cambia o borra.

begin;

create table if not exists public.vehiculo_documentos (
  id              uuid primary key default gen_random_uuid(),
  patente         text not null,
  tipo            text not null,
  vencimiento     date,
  archivo_path    text,
  archivo_nombre  text,
  archivo_tipo    text,
  notas           text,
  created_at      timestamptz not null default now()
);
create index if not exists vehiculo_documentos_patente on public.vehiculo_documentos (patente, tipo, created_at desc);

-- Si la patente es clave única en vehiculos, se enlaza (y se borra junto con el vehículo).
do $$ begin
  alter table public.vehiculo_documentos
    add constraint vehiculo_documentos_patente_fk foreign key (patente)
    references public.vehiculos (patente) on update cascade on delete cascade;
exception when others then
  raise notice 'Sin enlace a vehiculos: %', sqlerrm;
end $$;

alter table public.vehiculo_documentos enable row level security;
drop policy if exists leer on public.vehiculo_documentos;
drop policy if exists admin_todo on public.vehiculo_documentos;
create policy leer on public.vehiculo_documentos for select using (true);
create policy admin_todo on public.vehiculo_documentos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke insert, update, delete on public.vehiculo_documentos from anon;

-- Archivos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos-vehiculos', 'documentos-vehiculos', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "docs_vehiculos_leer"  on storage.objects;
drop policy if exists "docs_vehiculos_subir" on storage.objects;
drop policy if exists "docs_vehiculos_editar" on storage.objects;
drop policy if exists "docs_vehiculos_borrar" on storage.objects;

create policy "docs_vehiculos_leer" on storage.objects for select
  using (bucket_id = 'documentos-vehiculos');
create policy "docs_vehiculos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos-vehiculos' and public.es_admin());
create policy "docs_vehiculos_editar" on storage.objects for update to authenticated
  using (bucket_id = 'documentos-vehiculos' and public.es_admin())
  with check (bucket_id = 'documentos-vehiculos' and public.es_admin());
create policy "docs_vehiculos_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'documentos-vehiculos' and public.es_admin());

commit;

-- Comprobación: debe mostrar 2 políticas de la tabla y 4 del bucket
select 'tabla' as donde, policyname from pg_policies where tablename = 'vehiculo_documentos'
union all
select 'bucket', policyname from pg_policies where tablename = 'objects' and policyname like 'docs_vehiculos_%';
