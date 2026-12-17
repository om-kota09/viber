-- Proves the synced library's row level security (see
-- supabase/migrations/20261216000000_synced_library.sql) without leaving anything behind.
--
-- Run it as the database owner (postgres), e.g. in the Supabase SQL editor. Everything happens
-- inside one transaction that ends in ROLLBACK: the two test accounts and their rows are gone
-- afterwards. Each check adds a line to the result; any line starting with FAIL is a problem.

begin;

-- Two temporary accounts, A and B, that only exist inside this transaction.
insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('00000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'rls-a@example.invalid', now(), now()),
  ('00000000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', 'rls-b@example.invalid', now(), now());

create temporary table rls_results (step bigint, result text) on commit drop;

do $$
declare
  user_a constant uuid := '00000000-0000-4000-8000-00000000000a';
  user_b constant uuid := '00000000-0000-4000-8000-00000000000b';
  affected integer;
  results text[] := '{}';
  seen integer;
  song jsonb := '{"id": 3135556, "title": "Harder", "artist": "Daft Punk", "album": "Discovery",
                  "artworkUrl": null, "previewUrl": null, "deezerUrl": "https://www.deezer.com/track/3135556",
                  "durationSeconds": 224, "explicit": false}';
begin
  -- ---- As account A: add one row to each table, and see them.
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.viber_liked_songs (song_id, title, artist, deezer_url)
    values (3135556, 'Harder', 'Daft Punk', 'https://www.deezer.com/track/3135556');
  insert into public.viber_disliked_songs (song_id, title, artist, deezer_url)
    values (1109731, 'Lose Yourself', 'Eminem', 'https://www.deezer.com/track/1109731');
  insert into public.viber_saved_playlists (playlist_id, title, based_on, songs)
    values ('pl-a', 'rainy sunday', 'a vibe', jsonb_build_array(song));

  select (select count(*) from public.viber_liked_songs)
       + (select count(*) from public.viber_disliked_songs)
       + (select count(*) from public.viber_saved_playlists) into seen;
  results := results || text(
    case when seen = 3 then 'PASS' else 'FAIL' end || ' A sees own rows: ' || seen || ' (expect 3)');

  select count(*) into seen from public.viber_liked_songs where user_id = user_a;
  results := results || text(
    case when seen = 1 then 'PASS' else 'FAIL' end || ' user_id defaulted to auth.uid(): ' || seen || ' (expect 1)');

  -- ---- As account B: A's rows are invisible and untouchable.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select (select count(*) from public.viber_liked_songs)
       + (select count(*) from public.viber_disliked_songs)
       + (select count(*) from public.viber_saved_playlists) into seen;
  results := results || text(
    case when seen = 0 then 'PASS' else 'FAIL' end || ' B select sees A rows: ' || seen || ' (expect 0)');

  update public.viber_liked_songs set title = 'hacked' where user_id = user_a;
  get diagnostics affected = row_count;
  results := results || text(
    case when affected = 0 then 'PASS' else 'FAIL' end || ' B update liked of A: ' || affected || ' rows (expect 0)');

  update public.viber_saved_playlists set title = 'hacked';
  get diagnostics affected = row_count;
  results := results || text(
    case when affected = 0 then 'PASS' else 'FAIL' end || ' B update saved (all): ' || affected || ' rows (expect 0)');

  delete from public.viber_liked_songs;
  get diagnostics affected = row_count;
  results := results || text(
    case when affected = 0 then 'PASS' else 'FAIL' end || ' B delete liked (all): ' || affected || ' rows (expect 0)');

  delete from public.viber_disliked_songs where user_id = user_a;
  get diagnostics affected = row_count;
  results := results || text(
    case when affected = 0 then 'PASS' else 'FAIL' end || ' B delete disliked of A: ' || affected || ' rows (expect 0)');

  delete from public.viber_saved_playlists;
  get diagnostics affected = row_count;
  results := results || text(
    case when affected = 0 then 'PASS' else 'FAIL' end || ' B delete saved (all): ' || affected || ' rows (expect 0)');

  begin
    insert into public.viber_liked_songs (user_id, song_id, title, artist, deezer_url)
      values (user_a, 1, 'Planted', 'Someone', 'https://www.deezer.com/track/1');
    results := results || text('FAIL B insert with user_id = A was accepted');
  exception when insufficient_privilege then
    results := results || text('PASS B insert with user_id = A rejected: ' || sqlerrm);
  end;

  begin
    insert into public.viber_saved_playlists (user_id, playlist_id, title, based_on, songs)
      values (user_a, 'planted', 'planted', 'b', jsonb_build_array(song));
    results := results || text('FAIL B insert saved with user_id = A was accepted');
  exception when insufficient_privilege then
    results := results || text('PASS B insert saved with user_id = A rejected: ' || sqlerrm);
  end;

  -- B also cannot move one of its own rows over to A.
  insert into public.viber_liked_songs (song_id, title, artist, deezer_url)
    values (2, 'Mine', 'B', 'https://www.deezer.com/track/2');
  begin
    update public.viber_liked_songs set user_id = user_a where song_id = 2;
    results := results || text('FAIL B moved its row to A');
  exception when insufficient_privilege then
    results := results || text('PASS B moving own row to A rejected: ' || sqlerrm);
  end;

  -- ---- As anon (signed out): no access at all.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;

  begin
    select count(*) into seen from public.viber_liked_songs;
    results := results || text('FAIL anon select liked returned ' || seen || ' rows instead of being denied');
  exception when insufficient_privilege then
    results := results || text('PASS anon select liked denied: ' || sqlerrm);
  end;
  begin
    select count(*) into seen from public.viber_saved_playlists;
    results := results || text('FAIL anon select saved returned ' || seen || ' rows instead of being denied');
  exception when insufficient_privilege then
    results := results || text('PASS anon select saved denied: ' || sqlerrm);
  end;
  begin
    insert into public.viber_disliked_songs (user_id, song_id, title, artist, deezer_url)
      values (user_a, 3, 'x', 'y', 'https://www.deezer.com/track/3');
    results := results || text('FAIL anon insert accepted');
  exception when insufficient_privilege then
    results := results || text('PASS anon insert denied: ' || sqlerrm);
  end;

  -- ---- Back as A: nothing of A's was changed by B, and B's planted rows are not visible.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into seen from public.viber_liked_songs where title = 'Harder';
  results := results || text(
    case when seen = 1 then 'PASS' else 'FAIL' end || ' A rows unchanged, B rows hidden: liked=' || seen
    || ', total liked visible=' || (select count(*) from public.viber_liked_songs) || ' (expect 1, 1)');

  -- ---- Size limits and the per-account row cap (500 saved playlists).
  begin
    insert into public.viber_saved_playlists (playlist_id, title, based_on, songs)
      values ('too-long', repeat('x', 81), 'a vibe', jsonb_build_array(song));
    results := results || text('FAIL 81-character title accepted');
  exception when check_violation then
    results := results || text('PASS 81-character title rejected');
  end;
  begin
    insert into public.viber_saved_playlists (playlist_id, title, based_on, songs)
      values ('empty', 'empty', 'a vibe', '[]');
    results := results || text('FAIL empty songs array accepted');
  exception when check_violation then
    results := results || text('PASS empty songs array rejected');
  end;
  begin
    insert into public.viber_liked_songs (song_id, title, artist, deezer_url)
      values (4, 'x', 'y', 'javascript:alert(1)');
    results := results || text('FAIL non-https deezer_url accepted');
  exception when check_violation then
    results := results || text('PASS non-https deezer_url rejected');
  end;

  insert into public.viber_saved_playlists (playlist_id, title, based_on, songs)
    select 'cap-' || n, 'cap ' || n, 'a vibe', jsonb_build_array(song) from generate_series(2, 500) as n;
  select count(*) into seen from public.viber_saved_playlists;
  begin
    insert into public.viber_saved_playlists (playlist_id, title, based_on, songs)
      values ('cap-501', 'one too many', 'a vibe', jsonb_build_array(song));
    results := results || text('FAIL 501st saved playlist accepted (had ' || seen || ')');
  exception when check_violation then
    results := results || text('PASS 501st saved playlist rejected (had ' || seen || '): ' || sqlerrm);
  end;

  reset role;
  insert into rls_results (step, result) select step, result from unnest(results) with ordinality as r(result, step);
end;
$$;

select step, result from rls_results order by step;

rollback;
