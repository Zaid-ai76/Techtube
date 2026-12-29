create extension if not exists vector with schema extensions;

create table if not exists public.content_embeddings (
  profile_id uuid not null references auth.users(id) on delete cascade,
  content_id text not null,
  embedding extensions.vector(768) not null,
  source text,
  updated_at timestamptz not null default now(),
  primary key (profile_id, content_id)
);

create table if not exists public.user_taste_profiles (
  profile_id uuid primary key references auth.users(id) on delete cascade,
  taste_embedding extensions.vector(768) not null,
  updated_at timestamptz not null default now()
);

create index if not exists content_embeddings_cosine_idx
  on public.content_embeddings using hnsw (embedding extensions.vector_cosine_ops);

alter table public.content_embeddings enable row level security;
alter table public.user_taste_profiles enable row level security;

drop policy if exists "Users manage their content embeddings" on public.content_embeddings;
create policy "Users manage their content embeddings"
  on public.content_embeddings
  for all
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

drop policy if exists "Users manage their taste profile" on public.user_taste_profiles;
create policy "Users manage their taste profile"
  on public.user_taste_profiles
  for all
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

create or replace function public.sync_recommendation_embedding(
  p_profile_id uuid,
  p_content_id text,
  p_embedding extensions.vector(768),
  p_taste_embedding extensions.vector(768) default null,
  p_source text default null
)
returns void
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_profile_id then
    raise exception 'Profile does not match the authenticated user'
      using errcode = '42501';
  end if;

  insert into public.content_embeddings (profile_id, content_id, embedding, source, updated_at)
  values (p_profile_id, p_content_id, p_embedding, p_source, now())
  on conflict (profile_id, content_id) do update
    set embedding = excluded.embedding,
        source = excluded.source,
        updated_at = excluded.updated_at;

  if p_taste_embedding is not null then
    insert into public.user_taste_profiles (profile_id, taste_embedding, updated_at)
    values (p_profile_id, p_taste_embedding, now())
    on conflict (profile_id) do update
      set taste_embedding = excluded.taste_embedding,
          updated_at = excluded.updated_at;
  end if;
end;
$$;

revoke all on function public.sync_recommendation_embedding(uuid, text, extensions.vector, extensions.vector, text) from public, anon;
grant execute on function public.sync_recommendation_embedding(uuid, text, extensions.vector, extensions.vector, text) to authenticated;

grant select, insert, update, delete on public.content_embeddings to authenticated;
grant select, insert, update, delete on public.user_taste_profiles to authenticated;
