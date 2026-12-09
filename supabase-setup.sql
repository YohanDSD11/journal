-- À coller UNE FOIS dans Supabase : menu "SQL Editor" > "New query" > Run.
-- Crée la table des données et le dossier privé des captures, protégés par ton compte.

create table if not exists public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind    text not null,
  id      text not null,
  ua      bigint not null,
  del     boolean not null default false,
  data    jsonb,
  primary key (user_id, kind, id)
);

alter table public.items enable row level security;

-- Droits d'accès à la table (nécessaires sur les projets récents, sinon : "permission denied for table items")
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.items to authenticated;

drop policy if exists "items_own" on public.items;
create policy "items_own" on public.items
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Dossier privé pour les captures
insert into storage.buckets (id, name, public)
values ('captures', 'captures', false)
on conflict (id) do nothing;

drop policy if exists "captures_select" on storage.objects;
drop policy if exists "captures_insert" on storage.objects;
drop policy if exists "captures_update" on storage.objects;
drop policy if exists "captures_delete" on storage.objects;

create policy "captures_select" on storage.objects for select to authenticated
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "captures_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "captures_update" on storage.objects for update to authenticated
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "captures_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text);
