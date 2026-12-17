-- Synced library for signed-in Viber listeners (optional sign-in sync).
--
-- Signed-out visitors keep using browser-only storage (localStorage) and never touch these
-- tables. A signed-in listener's liked songs, disliked songs and saved playlists are kept here so
-- they follow them between devices. Each row belongs to one account (user_id), and row level
-- security lets an account read and change only its own rows. Anonymous (signed-out) requests
-- get no access at all.
--
-- The names start with viber_ so they cannot clash with the older prototype's tables
-- (users, playlists, feedback, shares, ...) that may still exist in this database.
--
-- Client times (liked_at, disliked_at, saved_at, edited_at) are the app's own timestamps, used
-- for newest-first order and for merging two devices' libraries. created_at and updated_at are
-- set by the database.

-- ---------------------------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------------------------

-- Keeps updated_at current on every update.
create or replace function public.viber_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Refuses an insert once the account already has the table's limit of rows, so one account
-- cannot store unbounded data. The limit is the trigger's first argument. A transaction-scoped
-- advisory lock per (table, account) stops two parallel inserts both slipping under the cap.
-- security invoker: the count runs under the caller's row level security, which is exactly the
-- caller's own rows, because the insert policy only allows user_id = auth.uid().
create or replace function public.viber_enforce_row_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  row_cap integer := tg_argv[0]::integer;
  row_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(tg_table_name || ':' || new.user_id::text, 0));
  execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name)
    into row_count
    using new.user_id;
  if row_count >= row_cap then
    raise exception 'Library limit reached: at most % rows in %', row_cap, tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.viber_touch_updated_at() from public, anon;
revoke all on function public.viber_enforce_row_cap() from public, anon;

-- ---------------------------------------------------------------------------------------------
-- Liked songs (mirrors LikedSong in src/lib/libraryBackup.ts)
-- ---------------------------------------------------------------------------------------------

create table public.viber_liked_songs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id bigint not null check (song_id > 0),
  title text not null check (char_length(title) between 1 and 500),
  artist text not null check (char_length(artist) between 1 and 500),
  album text not null default '' check (char_length(album) <= 500),
  artwork_url text check (artwork_url is null or (char_length(artwork_url) <= 2000 and artwork_url like 'https://%')),
  preview_url text check (preview_url is null or (char_length(preview_url) <= 2000 and preview_url like 'https://%')),
  deezer_url text not null check (char_length(deezer_url) <= 2000 and deezer_url like 'https://%'),
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  explicit boolean not null default false,
  liked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, song_id)
);

-- ---------------------------------------------------------------------------------------------
-- Disliked songs (mirrors DislikedSong)
-- ---------------------------------------------------------------------------------------------

create table public.viber_disliked_songs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id bigint not null check (song_id > 0),
  title text not null check (char_length(title) between 1 and 500),
  artist text not null check (char_length(artist) between 1 and 500),
  album text not null default '' check (char_length(album) <= 500),
  artwork_url text check (artwork_url is null or (char_length(artwork_url) <= 2000 and artwork_url like 'https://%')),
  preview_url text check (preview_url is null or (char_length(preview_url) <= 2000 and preview_url like 'https://%')),
  deezer_url text not null check (char_length(deezer_url) <= 2000 and deezer_url like 'https://%'),
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  explicit boolean not null default false,
  disliked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, song_id)
);

-- ---------------------------------------------------------------------------------------------
-- Saved playlists (mirrors SavedPlaylist). songs is a JSON array of SongInfo objects, kept in
-- the order the listener arranged them.
-- ---------------------------------------------------------------------------------------------

create table public.viber_saved_playlists (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The app's own playlist id (crypto.randomUUID() today; backups may carry other short ids).
  playlist_id text not null check (char_length(playlist_id) between 1 and 100),
  -- Names are cleaned to at most 80 characters by cleanPlaylistTitle (MAX_PLAYLIST_TITLE_LENGTH).
  title text not null check (char_length(title) between 1 and 80),
  -- What the playlist was made from, e.g. "15 listener playlists" or "a backup".
  based_on text not null check (char_length(based_on) between 1 and 500),
  -- Optional link back to the page that makes it again: this site's own path only ("/vibe?v=...").
  vibe_href text check (
    vibe_href is null
    or (char_length(vibe_href) <= 2000 and vibe_href like '/%' and vibe_href not like '//%' and position('\' in vibe_href) = 0)
  ),
  songs jsonb not null check (
    jsonb_typeof(songs) = 'array'
    and jsonb_array_length(songs) between 1 and 500
    and pg_column_size(songs) <= 1000000
  ),
  saved_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, playlist_id)
);

-- ---------------------------------------------------------------------------------------------
-- Triggers: updated_at and per-account row caps
-- ---------------------------------------------------------------------------------------------

create trigger viber_liked_songs_touch before update on public.viber_liked_songs
  for each row execute function public.viber_touch_updated_at();
create trigger viber_disliked_songs_touch before update on public.viber_disliked_songs
  for each row execute function public.viber_touch_updated_at();
create trigger viber_saved_playlists_touch before update on public.viber_saved_playlists
  for each row execute function public.viber_touch_updated_at();

create trigger viber_liked_songs_cap before insert on public.viber_liked_songs
  for each row execute function public.viber_enforce_row_cap('5000');
create trigger viber_disliked_songs_cap before insert on public.viber_disliked_songs
  for each row execute function public.viber_enforce_row_cap('5000');
create trigger viber_saved_playlists_cap before insert on public.viber_saved_playlists
  for each row execute function public.viber_enforce_row_cap('500');

-- ---------------------------------------------------------------------------------------------
-- Row level security: signed-in accounts see and change only their own rows; no anon access.
-- ---------------------------------------------------------------------------------------------

alter table public.viber_liked_songs enable row level security;
alter table public.viber_liked_songs force row level security;
alter table public.viber_disliked_songs enable row level security;
alter table public.viber_disliked_songs force row level security;
alter table public.viber_saved_playlists enable row level security;
alter table public.viber_saved_playlists force row level security;

revoke all on public.viber_liked_songs, public.viber_disliked_songs, public.viber_saved_playlists from anon, public;
revoke all on public.viber_liked_songs, public.viber_disliked_songs, public.viber_saved_playlists from authenticated;
grant select, insert, update, delete
  on public.viber_liked_songs, public.viber_disliked_songs, public.viber_saved_playlists
  to authenticated;

create policy viber_liked_songs_select on public.viber_liked_songs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy viber_liked_songs_insert on public.viber_liked_songs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy viber_liked_songs_update on public.viber_liked_songs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy viber_liked_songs_delete on public.viber_liked_songs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy viber_disliked_songs_select on public.viber_disliked_songs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy viber_disliked_songs_insert on public.viber_disliked_songs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy viber_disliked_songs_update on public.viber_disliked_songs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy viber_disliked_songs_delete on public.viber_disliked_songs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy viber_saved_playlists_select on public.viber_saved_playlists
  for select to authenticated using ((select auth.uid()) = user_id);
create policy viber_saved_playlists_insert on public.viber_saved_playlists
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy viber_saved_playlists_update on public.viber_saved_playlists
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy viber_saved_playlists_delete on public.viber_saved_playlists
  for delete to authenticated using ((select auth.uid()) = user_id);
