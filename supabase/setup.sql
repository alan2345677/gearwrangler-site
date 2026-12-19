-- =====================================================================
-- Handbook: the database behind "Log into your expedition".
--
-- Paste ALL of this into Supabase > SQL Editor > New query, then click Run.
-- Safe to run again later: it updates the rules and leaves your data alone.
--
-- What it sets up:
--   trips      one row per expedition, with its participant code, staff code, and the
--              trip info its staff fill in (meeting point, airport, notes)
--   members    one row per person per trip (name, role, gear, staff check, 1-1, flights)
--   messages   the trip board, plus each participant's private thread with staff
--
-- The rules (enforced here, on the server, not in the website):
--   - You only see a trip after entering its code.
--   - Staff codes are checked here and never sent to participants.
--   - Participants see their crew's names, not each other's gear or 1-1s.
--   - Flights: you always see your own, and the trip's staff see everyone's. The rest of
--     the crew sees yours only if you choose to share them.
--   - Only a trip's own staff can change its trip info, and the edit is signed with their name.
--   - You can edit or delete your own messages, and nobody else's. Edits are marked as edited.
--   - Super admins can join any trip as "WLV admin" (with staff powers) and leave it again.
--     They show up in that trip's crew list. Removing someone as an admin takes them off
--     every trip they joined this way.
--   - Managing people: super admins on a trip can remove anyone, edit their name and "about",
--     change their role (participant, Venture Fellow, guide), and delete any message.
--     A trip's Venture Fellows can do the same, but only to participants and guides.
--     Nobody can do this to themselves, and nobody can make someone an admin this way.
--     Someone who is removed can rejoin with the code (starting fresh).
--   - A private thread is visible only to that participant and the trip's staff.
--   - Only staff can verify gear, and only on their own trip.
--   - 10 wrong codes in an hour locks that account out of code guessing for the hour.
--   - Super admins (listed in the admins table) can add trips, including ones that aren't
--     on the public expedition list, change codes, and add or remove other admins on the
--     site. They see each trip's codes and head counts, not its people, gear, or messages.
--     Nobody can make themselves an admin: the first one is added here, by hand.
--   - A trip's Venture Fellows and super admins can turn off sections a trip doesn't need
--     (1-1s, and Travel: flights and sharing them). Turning one off hides it; nothing is deleted.
--   - Participants can add a photo of each piece of gear and of its tag, for their staff's
--     gear check. They go in the private "gear-photos" bucket: only that participant and
--     their trip's staff can see them, and only the participant can add or delete them.
--   - Super admins can give a trip its own photo and its own gear list. Photos go in the
--     public "trip-photos" storage bucket (anyone with the link can see a photo; only super
--     admins can upload, replace, or delete one). A trip's gear list replaces the site's
--     estimate for that trip, and only people on the trip see it.
-- =====================================================================


-- ---------- Tables ----------

create table if not exists public.trips (
  id            text primary key,          -- a short name you pick, e.g. 'patagonia-2026'
  expedition_id text not null,             -- the expedition's id in expeditions.json
  code          text not null unique,      -- participant code, e.g. 'PATAGONIA-7KQ3'
  staff_code    text not null unique,      -- staff code, e.g. 'PATAGONIA-STAFF-X9M2'
  starts        date,                      -- first day, for the countdown
  name          text,                      -- shown only if the expedition list doesn't have it
  location      text,
  dates         text,                      -- e.g. 'Dec. 28, 2026 - Jan. 5, 2027'
  ends          date,
  created_at    timestamptz not null default now(),
  constraint codes_differ check (code <> staff_code)
);

create table if not exists public.members (
  id              uuid primary key default gen_random_uuid(),
  trip_id         text not null references public.trips(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  about           text not null default '' check (char_length(about) <= 80),
  role            text not null check (role in ('participant', 'vf', 'guide')),
  booking_url     text check (booking_url is null or (booking_url like 'https://%' and char_length(booking_url) <= 300)),
  gear            jsonb not null default '{}'::jsonb check (pg_column_size(gear) < 20000),
  gear_updated_at timestamptz,
  review          jsonb,
  one_on_one      jsonb check (one_on_one is null or pg_column_size(one_on_one) < 1000),
  joined_at       timestamptz not null default now(),
  unique (trip_id, user_id)
);
create index if not exists members_user_idx on public.members (user_id);

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  trip_id     text not null references public.trips(id) on delete cascade,
  author_id   uuid references public.members(id) on delete set null,
  author_name text not null,
  author_role text not null,
  thread      uuid references public.members(id) on delete cascade,  -- empty = trip board; else that participant's private thread
  text        text not null check (char_length(text) between 1 and 2000),
  at          timestamptz not null default now()
);
create index if not exists messages_trip_idx on public.messages (trip_id, at);

create table if not exists public.code_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists code_attempts_idx on public.code_attempts (user_id, at);

-- Super admins. Add one in the SQL Editor (see SUPABASE-SETUP.md):
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
-- After that, admins can add other admins on the site (Manage trips > Admins).
create table if not exists public.admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now()
);

-- Added Nov 2026: trip info and flights. Leaves existing rows alone.
alter table public.trips   add column if not exists info jsonb
  check (info is null or pg_column_size(info) < 6000);
alter table public.members add column if not exists travel jsonb
  check (travel is null or pg_column_size(travel) < 3000);
alter table public.members add column if not exists travel_shared boolean not null default false;
alter table public.messages add column if not exists edited_at timestamptz;
-- Added Nov 2026: 'admin' is a super admin who joined from Manage trips.
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check
  check (role in ('participant', 'vf', 'guide', 'admin'));
-- Added Dec 2026: each trip's own photo and gear list, set by super admins.
--   photo      { path: 'trip-id/file.jpg' in the trip-photos bucket, credit }
--   gear_list  the same shape as gearNeeds in expeditions.json, plus extras (things to
--              bring that the site doesn't check) and when it was saved
alter table public.trips add column if not exists photo jsonb
  check (photo is null or pg_column_size(photo) < 1000);
alter table public.trips add column if not exists gear_list jsonb
  check (gear_list is null or pg_column_size(gear_list) < 8000);
-- Room for a longer packing list (up to 60 lines of 200 characters).
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.trips'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%gear_list%' loop
    execute format('alter table public.trips drop constraint %I', c);
  end loop;
end $$;
alter table public.trips add constraint trips_gear_list_check
  check (gear_list is null or pg_column_size(gear_list) < 24000);
-- Added Dec 2026: sections turned off for a trip, e.g. { "oneOnOne": false, "travel": false }.
-- Empty = everything on.
alter table public.trips add column if not exists features jsonb
  check (features is null or pg_column_size(features) < 500);
-- Added Dec 2026: photos of a participant's gear and its tags, for the staff check.
--   { "bag": { "gear": { path, at }, "tag": { path, at } }, ... }
--   path is <trip id>/<member id>/<kind of gear>-<gear|tag>-<number>.jpg in the gear-photos bucket.
alter table public.members add column if not exists gear_photos jsonb
  check (gear_photos is null or pg_column_size(gear_photos) < 6000);
-- Room for a photo of each packing list item too.
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.members'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%gear_photos%' loop
    execute format('alter table public.members drop constraint %I', c);
  end loop;
end $$;
alter table public.members add constraint members_gear_photos_check
  check (gear_photos is null or pg_column_size(gear_photos) < 30000);
-- Added Dec 2026: anonymous trip board posts, and emails about new board posts.
--   An anonymous post is stored as "Anonymous", with no author. Who wrote it is kept in
--   message_authors, which only super admins can read (through board_extras).
--   emailed_at: when the board-notify function emailed the trip about the post.
--   board_emails: whether this person wants those emails (they can turn them off).
alter table public.messages add column if not exists anonymous boolean not null default false;
alter table public.messages add column if not exists emailed_at timestamptz;
alter table public.members add column if not exists board_emails boolean not null default true;
create table if not exists public.message_authors (
  message_id uuid primary key references public.messages(id) on delete cascade,
  member_id  uuid references public.members(id) on delete set null,  -- they left: the name stays
  name       text not null
);

alter table public.trips         enable row level security;
alter table public.members       enable row level security;
alter table public.messages      enable row level security;
alter table public.code_attempts enable row level security;
alter table public.admins        enable row level security;
alter table public.message_authors enable row level security;  -- no policies: nobody reads it directly


-- ---------- Codes: tidy them so 'patagonia 7kq3' and 'PATAGONIA-7KQ3' match ----------

create or replace function public.normal_code(c text) returns text
language sql immutable set search_path = '' as $$
  select trim(both '-' from regexp_replace(upper(coalesce(c, '')), '[^A-Z0-9]+', '-', 'g'))
$$;

create or replace function public.trips_tidy() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.code := public.normal_code(new.code);
  new.staff_code := public.normal_code(new.staff_code);
  if exists (select 1 from public.trips t where t.id <> new.id
             and (t.code = new.staff_code or t.staff_code = new.code)) then
    raise exception 'That code is already used by another trip. Pick a different one.';
  end if;
  return new;
end $$;
drop trigger if exists trips_tidy on public.trips;
create trigger trips_tidy before insert or update on public.trips
  for each row execute function public.trips_tidy();


-- ---------- Helpers used by the rules ----------

create or replace function public.my_member_id(p_trip text) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m where m.trip_id = p_trip and m.user_id = auth.uid()
$$;

create or replace function public.is_staff(p_trip text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
                 where m.trip_id = p_trip and m.user_id = auth.uid() and m.role in ('vf', 'guide', 'admin'))
$$;

-- A trip as the website expects it. Codes are included only for the right people.
create or replace function public.trip_json(t public.trips, p_role text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', t.id,
    'expeditionId', t.expedition_id,
    'starts', t.starts,
    'code', case when p_role in ('participant', 'staff') then t.code end,
    'staffCode', case when p_role = 'staff' then t.staff_code end,
    'info', case when p_role in ('participant', 'staff') then t.info end,
    'gearList', case when p_role in ('participant', 'staff') then t.gear_list end,
    'features', t.features,  -- which sections are off; not secret, and the join screen uses it
    'photo', t.photo,
    'fallback', jsonb_strip_nulls(jsonb_build_object('name', t.name, 'location', t.location, 'when', t.dates, 'endsBy', t.ends))
  ))
$$;

-- True while this account is under 10 wrong codes in the last hour.
create or replace function public.code_tries_left() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.code_attempts a
          where a.user_id = auth.uid() and a.at > now() - interval '1 hour') < 10
$$;


-- ---------- What the website calls ----------

-- Look up a code. Returns the trip and whether it's a participant or staff code.
create or replace function public.find_trip_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c text := public.normal_code(p_code);
  t public.trips;
  r text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if c = '' then return null; end if;
  if not public.code_tries_left() then return jsonb_build_object('error', 'too_many'); end if;
  select * into t from public.trips where code = c;
  if found then r := 'participant';
  else
    select * into t from public.trips where staff_code = c;
    if found then r := 'staff'; end if;
  end if;
  if r is null then
    insert into public.code_attempts (user_id) values (auth.uid());
    return null;
  end if;
  return jsonb_build_object('role', r, 'trip', public.trip_json(t, null));
end $$;

-- Join a trip with its code. Returns your member id (the existing one if you'd already joined),
-- or nothing if the code is wrong. Wrong codes count toward the hourly limit.
create or replace function public.join_trip(
  p_code text, p_name text, p_about text default '', p_role text default null,
  p_booking_url text default null, p_gear jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c text := public.normal_code(p_code);
  t public.trips;
  r text;
  mid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not public.code_tries_left() then raise exception 'too_many'; end if;
  select * into t from public.trips where code = c;
  if found then r := 'participant';
  else
    select * into t from public.trips where staff_code = c;
    if found then r := case when p_role = 'guide' then 'guide' else 'vf' end; end if;
  end if;
  if r is null then
    insert into public.code_attempts (user_id) values (auth.uid());
    return null;
  end if;

  select m.id into mid from public.members m where m.trip_id = t.id and m.user_id = auth.uid();
  if mid is not null then return mid; end if;

  insert into public.members (trip_id, user_id, name, about, role, booking_url, gear, gear_updated_at)
  values (
    t.id, auth.uid(), left(trim(p_name), 40), left(trim(coalesce(p_about, '')), 80), r,
    case when r = 'participant' then null else nullif(trim(coalesce(p_booking_url, '')), '') end,
    case when r = 'participant' then coalesce(p_gear, '{}'::jsonb) else '{}'::jsonb end,
    case when r = 'participant' then now() end
  )
  returning id into mid;
  return mid;
end $$;

-- One of your trips: p_trip if you're on it, otherwise the one you most recently joined.
-- (Dropped first because it gained the p_trip input in Nov 2026.)
drop function if exists public.my_trip();
create or replace function public.my_trip(p_trip text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'memberId', m.id,
    'role', case when m.role = 'participant' then 'participant' else 'staff' end,
    'trip', public.trip_json(t, case when m.role = 'participant' then 'participant' else 'staff' end))
  from public.members m join public.trips t on t.id = m.trip_id
  where m.user_id = auth.uid()
  order by (m.trip_id is not distinct from p_trip) desc, m.joined_at desc
  limit 1
$$;

-- Every trip you're on, for switching between them.
create or replace function public.my_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'memberId', m.id, 'memberRole', m.role,
      'trip', public.trip_json(t, null) || jsonb_build_object('ends', t.ends))
    order by t.starts nulls last, t.created_at), '[]'::jsonb)
  from public.members m join public.trips t on t.id = m.trip_id
  where m.user_id = auth.uid()
$$;

-- Everyone on your trip. Staff see everything; participants see names and roles,
-- plus their own gear, staff check, and 1-1, and the flights of anyone who shares them.
-- (Dropped first because the columns it returns changed in Nov 2026.)
drop function if exists public.trip_members(text);
create function public.trip_members(p_trip text)
returns table (id uuid, name text, about text, role text, booking_url text, gear jsonb,
               gear_updated_at timestamptz, review jsonb, one_on_one jsonb, joined_at timestamptz,
               travel jsonb, travel_shared boolean, gear_photos jsonb, board_emails boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.name, m.about, m.role,
    case when m.role <> 'participant' then m.booking_url end,
    case when x.full then m.gear end,
    case when x.full then m.gear_updated_at end,
    case when x.full then m.review end,
    case when x.full then m.one_on_one end,
    m.joined_at,
    case when x.full or m.travel_shared then m.travel end,
    m.travel_shared,
    case when x.full then m.gear_photos end,
    case when m.user_id = auth.uid() then m.board_emails end
  from public.members m
  cross join lateral (select (m.user_id = auth.uid() or public.is_staff(p_trip)) as full) x
  where m.trip_id = p_trip and public.my_member_id(p_trip) is not null
  order by m.joined_at
$$;

-- Flights, tidied: only the expected fields, short, and dates/times in a fixed format.
-- A flight is { flight, airport, date 'YYYY-MM-DD', time 'HH:MM' } for arriving and for leaving.
create or replace function public.clean_leg(l jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object(
    'flight',  nullif(left(trim(coalesce(l->>'flight', '')), 40), ''),
    'airport', nullif(left(trim(coalesce(l->>'airport', '')), 60), ''),
    'date',    case when coalesce(l->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then l->>'date' end,
    'time',    case when coalesce(l->>'time', '') ~ '^\d{2}:\d{2}$' then l->>'time' end
  )), '{}'::jsonb)
$$;
create or replace function public.clean_travel(t jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object(
    'arrive', public.clean_leg(case when jsonb_typeof(t->'arrive') = 'object' then t->'arrive' end),
    'depart', public.clean_leg(case when jsonb_typeof(t->'depart') = 'object' then t->'depart' end)
  )), '{}'::jsonb)
$$;

-- A staff check, item by item: { "<item>": { s: ok|fix, note, sig, by, at } }. Items are the
-- kinds of gear the site checks and packing list items (x-...). sig is a short fingerprint of the
-- item when it was checked, so the website can tell when it changes. Each item is signed with
-- the name of the staff member who last changed it.
create or replace function public.clean_review_items(p jsonb, old jsonb, by_name text) returns jsonb
language sql stable set search_path = '' as $$
  select nullif(coalesce(jsonb_object_agg(x.k, x.v), '{}'::jsonb), '{}'::jsonb)
  from (
    select e.key as k, jsonb_strip_nulls(jsonb_build_object(
        's', e.value->>'s', 'note', c.note, 'sig', c.sig,
        'by', case when c.same then old->e.key->>'by' else by_name end,
        'at', case when c.same then old->e.key->'at' else to_jsonb(now()) end)) as v
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) as e
    cross join lateral (select nullif(left(trim(coalesce(e.value->>'note', '')), 300), '') as note,
                               left(coalesce(e.value->>'sig', ''), 64) as sig) n
    cross join lateral (select n.note, n.sig,
        coalesce(jsonb_typeof(old) = 'object' and old->e.key->>'s' = e.value->>'s'
          and old->e.key->>'note' is not distinct from n.note
          and coalesce(old->e.key->>'sig', '') = n.sig and old->e.key ? 'by', false) as same) c
    where jsonb_typeof(e.value) = 'object' and e.value->>'s' in ('ok', 'fix')
      and e.key ~ '^(bag|pad|pack|jacket|shoes|headlamp|baselayer|rainpants|x-[a-z0-9-]{1,40})$'
    order by e.key
    limit 100
  ) x
$$;

-- Gear photos, tidied: only the kinds of gear the site checks, plus packing list items
-- (keys like x-wool-socks, made by the website from each item's name; a photo of the item
-- only), and only files in this participant's own folder, named the way the website names them.
create or replace function public.clean_gear_photo(f jsonb, p_trip text, p_member uuid, p_cat text, p_kind text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(f) = 'object'
      and left(f->>'path', length(p_trip || '/' || p_member::text || '/' || p_cat || '-' || p_kind || '-'))
          = p_trip || '/' || p_member::text || '/' || p_cat || '-' || p_kind || '-'
      and substr(f->>'path', length(p_trip || '/' || p_member::text || '/' || p_cat || '-' || p_kind || '-') + 1) ~ '^[0-9]{10,16}\.jpg$'
    then jsonb_strip_nulls(jsonb_build_object('path', f->>'path',
      'at', case when coalesce(f->>'at', '') ~ '^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$' then f->>'at' end))
  end
$$;
create or replace function public.clean_gear_photos(p jsonb, p_trip text, p_member uuid) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(coalesce(jsonb_object_agg(c.cat, c.v), '{}'::jsonb), '{}'::jsonb)
  from (
    select k.cat, jsonb_strip_nulls(jsonb_build_object(
      'gear', public.clean_gear_photo(p->k.cat->'gear', p_trip, p_member, k.cat, 'gear'),
      'tag',  case when k.cat !~ '^x-' then public.clean_gear_photo(p->k.cat->'tag', p_trip, p_member, k.cat, 'tag') end)) as v
    from (select unnest(array['bag', 'pad', 'pack', 'jacket', 'shoes', 'headlamp', 'baselayer', 'rainpants']) as cat
          union
          (select e.key from jsonb_object_keys(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) as e(key)
            where e.key ~ '^x-[a-z0-9-]{1,40}$' order by e.key limit 80)) as k(cat)
    where jsonb_typeof(p) = 'object' and jsonb_typeof(p->k.cat) = 'object'
  ) c
  where c.v <> '{}'::jsonb
$$;

-- Trip info, filled in by the trip's staff: where and when to meet, which airport to fly
-- into, when to book flights home after, and notes. Saving empty fields clears them.
-- Returns what was saved, signed with the staff member's name.
create or replace function public.set_trip_info(p_trip text, p_info jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.members;
  clean jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into me from public.members m
    where m.trip_id = p_trip and m.user_id = auth.uid() and m.role in ('vf', 'guide', 'admin');
  if me.id is null then raise exception 'Only this trip''s staff can do that.'; end if;
  clean := jsonb_strip_nulls(jsonb_build_object(
    'meetPlace',   nullif(left(trim(coalesce(p_info->>'meetPlace', '')), 200), ''),
    'meetTime',    nullif(left(trim(coalesce(p_info->>'meetTime', '')), 100), ''),
    'airport',     nullif(left(trim(coalesce(p_info->>'airport', '')), 120), ''),
    'departAfter', nullif(left(trim(coalesce(p_info->>'departAfter', '')), 100), ''),
    'notes',       nullif(left(trim(coalesce(p_info->>'notes', '')), 2000), '')));
  if clean = '{}'::jsonb then
    update public.trips set info = null where id = p_trip;
    return null;
  end if;
  clean := clean || jsonb_build_object('byName', me.name, 'at', now());
  update public.trips set info = clean where id = p_trip;
  return clean;
end $$;


-- ---------- Super admins ----------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid())
$$;

create or replace function public.admin_only() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not public.is_admin() then raise exception 'Only super admins can do that.'; end if;
end $$;

-- Codes an admin sets must be hard to guess, and not used by any other trip.
create or replace function public.check_new_codes(p_trip text, p_code text, p_staff text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  c text := public.normal_code(p_code);
  s text := public.normal_code(p_staff);
begin
  if char_length(c) < 8 or c !~ '[0-9]' or char_length(s) < 8 or s !~ '[0-9]' then
    raise exception 'Codes need at least 8 characters, including a number, so they''re hard to guess.';
  end if;
  if char_length(c) > 40 or char_length(s) > 40 then raise exception 'Keep codes under 40 characters.'; end if;
  if c = s then raise exception 'The participant and staff codes must be different.'; end if;
  if exists (select 1 from public.trips t where t.id is distinct from p_trip
             and (t.code in (c, s) or t.staff_code in (c, s))) then
    raise exception 'That code is already used by another trip. Pick a different one.';
  end if;
end $$;

-- Every trip, with its codes and head counts. Admins only.
create or replace function public.admin_trips() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_only();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'expeditionId', t.expedition_id, 'code', t.code, 'staffCode', t.staff_code,
      'starts', t.starts, 'ends', t.ends, 'createdAt', t.created_at,
      'photo', t.photo, 'gearList', t.gear_list, 'features', t.features,
      'fallback', jsonb_strip_nulls(jsonb_build_object('name', t.name, 'location', t.location, 'when', t.dates, 'endsBy', t.ends)),
      'participants', (select count(*) from public.members m where m.trip_id = t.id and m.role = 'participant'),
      'staff', (select count(*) from public.members m where m.trip_id = t.id and m.role in ('vf', 'guide')),
      'joined', exists (select 1 from public.members m where m.trip_id = t.id and m.user_id = auth.uid()),
      'joinedAs', (select m.role from public.members m where m.trip_id = t.id and m.user_id = auth.uid())
    ) order by t.starts nulls last, t.created_at)
    from public.trips t), '[]'::jsonb);
end $$;

-- Add a trip. Either pick an expedition from the public list (p_expedition_id), or leave
-- that empty and type in a name, location, and dates for a trip that isn't on the list.
-- For listed expeditions the name, location, and dates are kept as a backup in case it
-- later drops off the list. Returns the new trip's id.
create or replace function public.admin_add_trip(
  p_expedition_id text, p_code text, p_staff_code text, p_starts date, p_ends date,
  p_name text default null, p_location text default null, p_dates text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  exp_id text := trim(coalesce(p_expedition_id, ''));
  nm text := nullif(left(trim(coalesce(p_name, '')), 120), '');
  base text;
  new_id text;
  n int := 1;
begin
  perform public.admin_only();
  if exp_id = '' then
    if nm is null then raise exception 'Add the trip''s name.'; end if;
    exp_id := 'custom-' || trim(both '-' from left(regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g'), 50));
    if exp_id = 'custom-' then exp_id := 'custom-trip'; end if;
  end if;
  if p_starts is null then raise exception 'Add the first day.'; end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'The last day is before the first day.'; end if;
  perform public.check_new_codes(null, p_code, p_staff_code);
  base := left(regexp_replace(lower(exp_id), '[^a-z0-9]+', '-', 'g'), 60) || '-' || to_char(p_starts, 'YYYY');
  new_id := base;
  while exists (select 1 from public.trips where id = new_id) loop
    n := n + 1;
    new_id := base || '-' || n;
  end loop;
  insert into public.trips (id, expedition_id, code, staff_code, starts, ends, name, location, dates)
  values (new_id, exp_id, p_code, p_staff_code, p_starts, p_ends,
          nm, nullif(left(trim(coalesce(p_location, '')), 120), ''), nullif(left(trim(coalesce(p_dates, '')), 80), ''));
  return new_id;
end $$;

-- Change a trip's codes and dates, plus its name, location, and dates text if those are
-- given (left empty = unchanged). People already on the trip stay on it.
create or replace function public.admin_update_trip(
  p_trip text, p_code text, p_staff_code text, p_starts date, p_ends date,
  p_name text default null, p_location text default null, p_dates text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_only();
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'That trip no longer exists.'; end if;
  if p_starts is null then raise exception 'Add the first day.'; end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'The last day is before the first day.'; end if;
  if p_name is not null and trim(p_name) = '' then raise exception 'Add the trip''s name.'; end if;
  perform public.check_new_codes(p_trip, p_code, p_staff_code);
  update public.trips set code = p_code, staff_code = p_staff_code, starts = p_starts, ends = p_ends,
    name     = case when p_name is null then name else left(trim(p_name), 120) end,
    location = case when p_location is null then location else nullif(left(trim(p_location), 120), '') end,
    dates    = case when p_dates is null then dates else nullif(left(trim(p_dates), 80), '') end
  where id = p_trip;
end $$;

-- Everyone who is a super admin. Admins only.
create or replace function public.admin_list_admins() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_only();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', a.user_id, 'email', u.email, 'addedAt', a.added_at, 'addedBy', b.email,
      'you', a.user_id = auth.uid()) order by a.added_at)
    from public.admins a
    join auth.users u on u.id = a.user_id
    left join auth.users b on b.id = a.added_by), '[]'::jsonb);
end $$;

-- Make someone an admin by their account email. They need an account on the site first.
create or replace function public.admin_add_admin(p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  perform public.admin_only();
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(coalesce(p_email, ''))) limit 1;
  if uid is null then
    raise exception 'No account uses that email yet. Ask them to create one on My trip, then add them.';
  end if;
  insert into public.admins (user_id, added_by) values (uid, auth.uid()) on conflict (user_id) do nothing;
  return public.admin_list_admins();
end $$;

-- Remove an admin. You can't remove yourself, so there's always at least one admin.
create or replace function public.admin_remove_admin(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_only();
  if p_user = auth.uid() then raise exception 'You can''t remove yourself. Ask another admin.'; end if;
  delete from public.admins where user_id = p_user;
  delete from public.members where user_id = p_user and role = 'admin';  -- off the trips they joined as admin
  return public.admin_list_admins();
end $$;


-- Join a trip as "WLV admin", with staff powers. If you're already on it, nothing changes.
create or replace function public.admin_join_trip(p_trip text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  nm text := left(trim(coalesce(p_name, '')), 40);
  mid uuid;
begin
  perform public.admin_only();
  if nm = '' then raise exception 'Add your name, as crews will see it.'; end if;
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'That trip no longer exists.'; end if;
  select m.id into mid from public.members m where m.trip_id = p_trip and m.user_id = auth.uid();
  if mid is not null then return mid; end if;
  insert into public.members (trip_id, user_id, name, role) values (p_trip, auth.uid(), nm, 'admin')
  returning id into mid;
  return mid;
end $$;

-- Join every trip that hasn't ended. Returns how many you joined.
create or replace function public.admin_join_all(p_name text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  n int := 0;
begin
  perform public.admin_only();
  if trim(coalesce(p_name, '')) = '' then raise exception 'Add your name, as crews will see it.'; end if;
  for t in select tr.id from public.trips tr
           where (tr.ends is null or tr.ends >= current_date)
             and not exists (select 1 from public.members m where m.trip_id = tr.id and m.user_id = auth.uid())
  loop
    perform public.admin_join_trip(t.id, p_name);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Leave a trip you joined as "WLV admin". Your messages stay, under your name.
create or replace function public.admin_leave_trip(p_trip text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from public.members where trip_id = p_trip and user_id = auth.uid() and role = 'admin';
  if not found then raise exception 'You''re not on that trip as an admin.'; end if;
end $$;


-- ---------- Sections a trip doesn't need (its Venture Fellows and super admins) ----------

-- Turn 1-1s or Travel off (false) or back on (true) for a trip. Only the trip's Venture
-- Fellows and super admins can. Returns what's off now ({} when everything is on).
create or replace function public.set_trip_features(p_trip text, p_features jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  off jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not (public.is_admin() or exists (select 1 from public.members m
          where m.trip_id = p_trip and m.user_id = auth.uid() and m.role = 'vf')) then
    raise exception 'Only this trip''s Venture Fellows and super admins can do that.';
  end if;
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'That trip no longer exists.'; end if;
  off := jsonb_strip_nulls(jsonb_build_object(
    'oneOnOne', case when p_features->'oneOnOne' = 'false'::jsonb then false end,
    'travel',   case when p_features->'travel' = 'false'::jsonb then false end));
  update public.trips set features = nullif(off, '{}'::jsonb) where id = p_trip;
  return off;
end $$;


-- ---------- Trip photos and gear lists (super admins) ----------

-- A gear list, checked and tidied: only the kinds of gear the site checks (the same keys as
-- PERSONAL_GEAR in index.html), the conditions
-- it checks them against, a note, and extras (up to 40 things to bring, written by hand).
-- Raises a plain-language error if something is missing.
create or replace function public.clean_gear_list(g jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  items jsonb;
  extras jsonb;
  temp int;
  nights int;
begin
  if g is null or jsonb_typeof(g) <> 'object' then raise exception 'That gear list couldn''t be read.'; end if;
  select coalesce(jsonb_agg(k.c order by k.o), '[]'::jsonb) into items
    from unnest(array['bag', 'pad', 'pack', 'jacket', 'shoes', 'headlamp', 'baselayer', 'rainpants']) with ordinality as k(c, o)
    where jsonb_typeof(g->'items') = 'array' and g->'items' ? k.c;
  if coalesce(g->>'coldestTempF', '') !~ '^-?[0-9]{1,3}$' then raise exception 'Add the coldest night, in °F.'; end if;
  temp := (g->>'coldestTempF')::int;
  if temp < -60 or temp > 110 then raise exception 'The coldest night should be between -60°F and 110°F.'; end if;
  if coalesce(g->>'tripLengthNights', '') !~ '^[0-9]{1,2}$' then raise exception 'Add the number of nights (0 to 60).'; end if;
  nights := (g->>'tripLengthNights')::int;
  if nights > 60 then raise exception 'Add the number of nights (0 to 60).'; end if;
  if coalesce(g->>'terrain', '') not in ('light', 'backpacking', 'offtrail') then raise exception 'Pick the terrain.'; end if;
  if coalesce(g->>'rainLikelihood', '') not in ('casual', 'regular', 'sustained') then raise exception 'Pick how much rain to expect.'; end if;
  if coalesce(g->>'headlampUse', '') not in ('camp', 'backpacking', 'technical') then raise exception 'Pick how the headlamp gets used.'; end if;
  select coalesce(jsonb_agg(x.e order by x.n), '[]'::jsonb) into extras
    from (select left(trim(a.e), 200) as e, min(a.n) as n
          from jsonb_array_elements_text(case when jsonb_typeof(g->'extras') = 'array' then g->'extras' else '[]'::jsonb end)
               with ordinality as a(e, n)
          where trim(a.e) <> ''
          group by left(trim(a.e), 200)) x;
  if jsonb_array_length(extras) > 60 then raise exception 'Keep the packing list to 60 lines.'; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'items', items, 'coldestTempF', temp, 'tripLengthNights', nights,
    'terrain', g->>'terrain', 'rainLikelihood', g->>'rainLikelihood', 'headlampUse', g->>'headlampUse',
    'note', nullif(left(trim(coalesce(g->>'note', '')), 500), ''),
    'extras', case when jsonb_array_length(extras) > 0 then extras end));
end $$;

-- Give a trip its own gear list, or pass null to go back to the site's estimate.
-- Returns what was saved.
create or replace function public.admin_set_gear_list(p_trip text, p_list jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare clean jsonb;
begin
  perform public.admin_only();
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'That trip no longer exists.'; end if;
  if p_list is null or jsonb_typeof(p_list) = 'null' then
    update public.trips set gear_list = null where id = p_trip;
    return null;
  end if;
  clean := public.clean_gear_list(p_list) || jsonb_build_object('at', now());
  update public.trips set gear_list = clean where id = p_trip;
  return clean;
end $$;

-- Set a trip's photo, after the website uploads it to trip-photos/<trip id>/<file>.
-- An empty path goes back to the site's own photo. Returns what was saved.
create or replace function public.admin_set_trip_photo(p_trip text, p_path text, p_credit text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  path text := trim(coalesce(p_path, ''));
  clean jsonb;
begin
  perform public.admin_only();
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'That trip no longer exists.'; end if;
  if path = '' then
    update public.trips set photo = null where id = p_trip;
    return null;
  end if;
  if split_part(path, '/', 1) <> p_trip or path !~ '^[^/]+/[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$' then
    raise exception 'That photo couldn''t be saved. Try uploading it again.';
  end if;
  clean := jsonb_strip_nulls(jsonb_build_object('path', path,
    'credit', nullif(left(trim(coalesce(p_credit, '')), 120), '')));
  update public.trips set photo = clean where id = p_trip;
  return clean;
end $$;

-- Gear photos: a private bucket. Files go in <trip id>/<member id>/. The participant can add,
-- replace, and delete their own; they and their trip's staff can see them (through short-lived
-- links the website asks for). Nobody else can.
create or replace function public.can_use_gear_photo(p_name text, p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
    where m.trip_id = split_part(p_name, '/', 1) and m.id::text = split_part(p_name, '/', 2)
      and (m.user_id = auth.uid() or (not p_write and public.is_staff(m.trip_id))))
$$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gear-photos', 'gear-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists gear_photos_select on storage.objects;
create policy gear_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'gear-photos' and public.can_use_gear_photo(name, false));
drop policy if exists gear_photos_insert on storage.objects;
create policy gear_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'gear-photos' and public.can_use_gear_photo(name, true));
drop policy if exists gear_photos_update on storage.objects;
create policy gear_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'gear-photos' and public.can_use_gear_photo(name, true))
  with check (bucket_id = 'gear-photos' and public.can_use_gear_photo(name, true));
drop policy if exists gear_photos_delete on storage.objects;
create policy gear_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'gear-photos' and public.can_use_gear_photo(name, true));

-- The photo bucket. Public, so photos load without signing in (anyone with a photo's link can
-- see it). Only super admins can upload, replace, or delete, and only images up to 5 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists trip_photos_admin_select on storage.objects;
create policy trip_photos_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'trip-photos' and public.is_admin());
drop policy if exists trip_photos_admin_insert on storage.objects;
create policy trip_photos_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and public.is_admin());
drop policy if exists trip_photos_admin_update on storage.objects;
create policy trip_photos_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-photos' and public.is_admin())
  with check (bucket_id = 'trip-photos' and public.is_admin());
drop policy if exists trip_photos_admin_delete on storage.objects;
create policy trip_photos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and public.is_admin());


-- ---------- Managing people on a trip ----------

-- True if you may manage someone with this role on this trip: super admins on the trip can
-- manage anyone; the trip's Venture Fellows can manage participants and guides.
create or replace function public.can_manage(p_trip text, p_target_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_member_id(p_trip) is not null and (
    public.is_admin()
    or (p_target_role in ('participant', 'guide') and exists (
          select 1 from public.members m where m.trip_id = p_trip and m.user_id = auth.uid() and m.role = 'vf')))
$$;

-- The person you're about to manage, after checking you may.
create or replace function public.manage_target(p_member uuid) returns public.members
language plpgsql stable security definer set search_path = '' as $$
declare tgt public.members;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into tgt from public.members where id = p_member;
  if tgt.id is null then raise exception 'That person is no longer on this trip.'; end if;
  if tgt.user_id = auth.uid() then raise exception 'You can''t do that to yourself.'; end if;
  if not public.can_manage(tgt.trip_id, tgt.role) then raise exception 'You can''t manage that person.'; end if;
  return tgt;
end $$;

-- Remove someone from a trip. Their gear, flights, 1-1, and private thread go with them;
-- their trip-board posts stay under their name. They can rejoin with the code.
create or replace function public.manage_remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tgt public.members;
begin
  tgt := public.manage_target(p_member);
  delete from public.members where id = tgt.id;
end $$;

-- Super admins, from Manage trips: delete a trip for good. Its people, gear lists, flights,
-- 1-1s, and messages go with it. Photos in Storage stay (see SUPABASE-SETUP.md).
create or replace function public.admin_delete_trip(p_trip text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_only();
  delete from public.trips where id = p_trip;
  if not found then raise exception 'That trip no longer exists.'; end if;
end $$;

-- Super admins, from Manage trips: everyone on a trip, whether or not you've joined it.
create or replace function public.admin_trip_people(p_trip text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_only();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'name', m.name, 'role', m.role, 'about', m.about, 'joinedAt', m.joined_at,
      'you', m.user_id = auth.uid(), 'gearItems', (select count(*) from jsonb_object_keys(coalesce(m.gear, '{}'::jsonb))))
    order by m.role <> 'participant', m.joined_at)
    from public.members m where m.trip_id = p_trip), '[]'::jsonb);
end $$;

-- Super admins, from Manage trips: remove anyone from a trip but yourself (leave with Leave instead).
-- Same as Remove in the Crew tab: their gear, flights, 1-1, and private thread go with them,
-- their trip-board posts stay, and they can rejoin with the code.
create or replace function public.admin_remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare tgt public.members;
begin
  perform public.admin_only();
  select * into tgt from public.members where id = p_member;
  if tgt.id is null then raise exception 'That person is no longer on this trip.'; end if;
  if tgt.user_id = auth.uid() then raise exception 'You can''t remove yourself. Use Leave instead.'; end if;
  delete from public.members where id = tgt.id;
end $$;

-- Change someone's name, "about", or role. Leave a field empty (null) to keep it.
create or replace function public.manage_update_member(
  p_member uuid, p_name text default null, p_about text default null, p_role text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tgt public.members;
  new_role text;
begin
  tgt := public.manage_target(p_member);
  if p_name is not null and trim(p_name) = '' then raise exception 'Add a name.'; end if;
  new_role := coalesce(p_role, tgt.role);
  if new_role <> tgt.role then
    if tgt.role = 'admin' then raise exception 'WLV admins keep their role.'; end if;
    if new_role not in ('participant', 'vf', 'guide') then raise exception 'Pick participant, Venture Fellow, or guide.'; end if;
  end if;
  -- Lets members_guard (below) allow this one change, for this one person, in this transaction.
  perform set_config('app.manage_member', tgt.id::text, true);
  update public.members set
    name  = case when p_name is null then name else left(trim(p_name), 40) end,
    about = case when p_about is null then about else left(trim(p_about), 80) end,
    role  = new_role,
    booking_url = case when new_role = 'participant' then null else booking_url end
  where id = tgt.id;
  perform set_config('app.manage_member', '', true);
end $$;


-- ---------- Guards on saving ----------

-- Saving a member: you can change your own profile, gear, and 1-1, but not your own
-- staff check or your participant/staff status. Staff can change only the staff check
-- on a participant in their own trip. Changes made in the Supabase dashboard are not limited.
create or replace function public.members_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me public.members;
  incoming jsonb := new.review;
begin
  if auth.uid() is null then return new; end if;
  -- A change made by manage_update_member, which already checked who may do it.
  if current_setting('app.manage_member', true) = old.id::text then return new; end if;

  new.id := old.id; new.trip_id := old.trip_id; new.user_id := old.user_id; new.joined_at := old.joined_at;

  if old.user_id = auth.uid() then
    new.review := old.review;
    if old.role = 'participant' then new.role := 'participant';
    elsif old.role = 'admin' then new.role := 'admin';
    elsif new.role not in ('vf', 'guide') then new.role := old.role;
    end if;
    if new.role = 'participant' then new.booking_url := null; end if;
    new.booking_url := nullif(trim(coalesce(new.booking_url, '')), '');
    new.travel := public.clean_travel(new.travel);
    new.travel_shared := coalesce(new.travel_shared, false);
    new.gear_photos := public.clean_gear_photos(new.gear_photos, old.trip_id, old.id);
    return new;
  end if;

  select * into me from public.members m
    where m.trip_id = old.trip_id and m.user_id = auth.uid() and m.role in ('vf', 'guide', 'admin');
  if me.id is null or old.role <> 'participant' then
    raise exception 'Only this trip''s staff can do that.';
  end if;

  new := old;
  if incoming is not null and incoming is distinct from old.review then
    if coalesce(incoming->>'status', '') not in ('verified', 'changes', 'partial') then
      raise exception 'Unknown gear check.';
    end if;
    new.review := jsonb_strip_nulls(jsonb_build_object(
      'status',  incoming->>'status',
      'note',    left(coalesce(incoming->>'note', ''), 500),
      'gearSig', left(coalesce(incoming->>'gearSig', ''), 2000),
      'items',   public.clean_review_items(incoming->'items', old.review->'items', me.name),
      'byId',    me.id,
      'byName',  me.name,
      'at',      now()));
  end if;
  return new;
end $$;
drop trigger if exists members_guard on public.members;
create trigger members_guard before update on public.members
  for each row execute function public.members_guard();

-- Posting a message: the name, role, and time come from the server, not the browser.
create or replace function public.messages_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.members;
begin
  new.at := now();
  new.emailed_at := null;
  -- Anonymous: only post_anonymously can make these, and it records the author separately.
  if new.anonymous and new.author_id is null and current_setting('app.anon_post', true) = 'on' then
    new.author_name := 'Anonymous'; new.author_role := 'participant'; new.thread := null;
    return new;
  end if;
  new.anonymous := false;
  select * into a from public.members m where m.id = new.author_id;
  if a.id is null then raise exception 'Unknown author.'; end if;
  new.author_name := a.name;
  new.author_role := a.role;
  return new;
end $$;
drop trigger if exists messages_fill on public.messages;
create trigger messages_fill before insert on public.messages
  for each row execute function public.messages_fill();

-- Editing a message: only the text changes, and it's marked as edited.
create or replace function public.messages_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  -- The author left or was removed: the database unlinks their posts, which stay under their name.
  if new.author_id is null and old.author_id is not null
     and not exists (select 1 from public.members m where m.id = old.author_id) then
    return new;
  end if;
  new.id := old.id; new.trip_id := old.trip_id; new.author_id := old.author_id;
  new.author_name := old.author_name; new.author_role := old.author_role;
  new.thread := old.thread; new.at := old.at;
  new.anonymous := old.anonymous; new.emailed_at := old.emailed_at;
  new.edited_at := case when new.text is distinct from old.text then now() else old.edited_at end;
  return new;
end $$;
drop trigger if exists messages_edit on public.messages;
create trigger messages_edit before update on public.messages
  for each row execute function public.messages_edit();

-- ---------- Anonymous trip board posts ----------
-- Participants can post on the trip board without their name. Everyone sees "Anonymous";
-- super admins on the trip see who wrote it. Staff can still delete it, like any participant's post.
create or replace function public.post_anonymously(p_trip text, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.members; new_id uuid;
begin
  select * into me from public.members m where m.trip_id = p_trip and m.user_id = auth.uid();
  if me.id is null then raise exception 'Join this trip first.'; end if;
  if me.role <> 'participant' then raise exception 'Only participants can post anonymously.'; end if;
  perform set_config('app.anon_post', 'on', true);
  insert into public.messages (trip_id, author_id, author_name, author_role, thread, text, anonymous)
    values (p_trip, null, 'Anonymous', 'participant', null, p_text, true) returning id into new_id;
  perform set_config('app.anon_post', '', true);
  insert into public.message_authors (message_id, member_id, name) values (new_id, me.id, me.name);
  return new_id;
end $$;

-- True if you wrote this anonymous post (for editing and deleting it).
create or replace function public.my_anon_post(p_message uuid, p_trip text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_authors a
                 where a.message_id = p_message and a.member_id = public.my_member_id(p_trip))
$$;

-- For the trip board: which anonymous posts are yours, and (super admins only) who wrote each one.
create or replace function public.board_extras(p_trip text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mine', coalesce((select jsonb_agg(a.message_id) from public.message_authors a
                        join public.messages msg on msg.id = a.message_id
                      where msg.trip_id = p_trip and a.member_id = public.my_member_id(p_trip)), '[]'::jsonb),
    'authors', case when public.is_admin() then coalesce((select jsonb_object_agg(a.message_id, a.name)
                        from public.message_authors a join public.messages msg on msg.id = a.message_id
                      where msg.trip_id = p_trip), '{}'::jsonb) end)
  where public.my_member_id(p_trip) is not null
$$;

-- ---------- Emails about new trip board posts ----------
-- Turn your own board emails on or off for a trip.
create or replace function public.set_board_emails(p_trip text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set board_emails = coalesce(p_on, true) where trip_id = p_trip and user_id = auth.uid();
  if not found then raise exception 'Join this trip first.'; end if;
end $$;

-- Used by the board-notify Edge Function (with the service role key), never by the website.
-- Marks a new board post as emailed and returns who to email, once per post. Posts more than
-- an hour old are skipped, so a late retry doesn't send stale news.
create or replace function public.board_email_batch(p_message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare msg public.messages; t public.trips;
begin
  update public.messages set emailed_at = now()
    where id = p_message and thread is null and emailed_at is null and at > now() - interval '1 hour'
    returning * into msg;
  if msg.id is null then return null; end if;
  select * into t from public.trips where id = msg.trip_id;
  return jsonb_build_object(
    'tripId', t.id,
    'tripName', coalesce(nullif(t.name, ''), t.expedition_id, 'your trip'),
    'author', msg.author_name,
    'text', msg.text,
    'to', coalesce((select jsonb_agg(distinct u.email)
                      from public.members m join auth.users u on u.id = m.user_id
                     where m.trip_id = msg.trip_id and m.board_emails
                       and m.id is distinct from msg.author_id
                       and not exists (select 1 from public.message_authors a where a.message_id = msg.id and a.member_id = m.id)
                       and u.email is not null), '[]'::jsonb));
end $$;

-- ---------- Program dashboard ----------
-- Every trip you're staff on (VF, guide, or admin who joined), or every trip for super admins,
-- with its people and their gear, checks, and flights. The website works out the numbers.
create or replace function public.program_dashboard() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'trip', (public.trip_json(t, 'staff') - 'code' - 'staffCode') || jsonb_build_object('ends', t.ends),
      'memberRole', mm.role,
      'members', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name, 'role', m.role, 'gear', m.gear, 'review', m.review,
          'gear_photos', m.gear_photos, 'travel', m.travel, 'travel_shared', m.travel_shared,
          'one_on_one', m.one_on_one, 'joined_at', m.joined_at) order by m.joined_at), '[]'::jsonb)
        from public.members m where m.trip_id = t.id),
      'boardPosts', (select count(*) from public.messages msg where msg.trip_id = t.id and msg.thread is null)
    ) order by t.starts nulls last, t.created_at), '[]'::jsonb)
  from public.trips t
  left join public.members mm on mm.trip_id = t.id and mm.user_id = auth.uid()
  where auth.uid() is not null and (public.is_admin() or mm.role in ('vf', 'guide', 'admin'))
$$;


-- ---------- Who can read and write what ----------

drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_staff(trip_id));

drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated
  using      (user_id = auth.uid() or (public.is_staff(trip_id) and role = 'participant'))
  with check (user_id = auth.uid() or (public.is_staff(trip_id) and role = 'participant'));

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.my_member_id(trip_id) is not null
         and (thread is null or thread = public.my_member_id(trip_id) or public.is_staff(trip_id)));

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    author_id = public.my_member_id(trip_id)
    and (
      thread is null
      or (thread = author_id and not public.is_staff(trip_id))
      or (public.is_staff(trip_id) and exists (
            select 1 from public.members p
            where p.id = thread and p.trip_id = messages.trip_id and p.role = 'participant'))
    ));

-- Your own messages only (anonymous ones included).
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
  using      ((author_id is not null and author_id = public.my_member_id(trip_id)) or public.my_anon_post(id, trip_id))
  with check ((author_id is not null and author_id = public.my_member_id(trip_id)) or public.my_anon_post(id, trip_id));

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated
  using ((author_id is not null and author_id = public.my_member_id(trip_id))
         or public.my_anon_post(id, trip_id)
         or public.can_manage(trip_id, author_role));

-- Table access: nothing for signed-out visitors. Signed-in people go through the rules above.
revoke all on public.trips, public.members, public.messages, public.code_attempts, public.admins, public.message_authors from anon, authenticated;
grant select, update on public.members to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (text) on public.messages to authenticated;  -- the text only

-- Function access.
revoke execute on function
  public.normal_code(text), public.trips_tidy(), public.my_member_id(text), public.is_staff(text),
  public.trip_json(public.trips, text), public.code_tries_left(), public.find_trip_code(text),
  public.join_trip(text, text, text, text, text, jsonb), public.my_trip(text), public.my_trips(), public.trip_members(text),
  public.admin_join_trip(text, text), public.admin_join_all(text), public.admin_leave_trip(text),
  public.can_manage(text, text), public.manage_target(uuid), public.manage_remove_member(uuid),
  public.manage_update_member(uuid, text, text, text),
  public.members_guard(), public.messages_fill(), public.messages_edit(),
  public.clean_leg(jsonb), public.clean_travel(jsonb), public.set_trip_info(text, jsonb),
  public.clean_gear_photo(jsonb, text, uuid, text, text), public.clean_gear_photos(jsonb, text, uuid),
  public.clean_review_items(jsonb, jsonb, text),
  public.can_use_gear_photo(text, boolean),
  public.is_admin(), public.admin_only(), public.check_new_codes(text, text, text), public.admin_trips(),
  public.admin_add_trip(text, text, text, date, date, text, text, text),
  public.admin_update_trip(text, text, text, date, date, text, text, text),
  public.admin_list_admins(), public.admin_add_admin(text), public.admin_remove_admin(uuid),
  public.clean_gear_list(jsonb), public.admin_set_gear_list(text, jsonb), public.admin_set_trip_photo(text, text, text),
  public.set_trip_features(text, jsonb),
  public.post_anonymously(text, text), public.my_anon_post(uuid, text), public.board_extras(text),
  public.set_board_emails(text, boolean), public.board_email_batch(uuid), public.program_dashboard(),
  public.admin_trip_people(text), public.admin_remove_member(uuid), public.admin_delete_trip(text)
  from public, anon, authenticated;
grant execute on function
  public.my_member_id(text), public.is_staff(text), public.find_trip_code(text),
  public.join_trip(text, text, text, text, text, jsonb), public.my_trip(text), public.my_trips(), public.trip_members(text),
  public.set_trip_info(text, jsonb), public.can_use_gear_photo(text, boolean),
  public.admin_join_trip(text, text), public.admin_join_all(text), public.admin_leave_trip(text),
  public.can_manage(text, text), public.manage_remove_member(uuid), public.manage_update_member(uuid, text, text, text),
  public.is_admin(), public.admin_trips(),
  public.admin_add_trip(text, text, text, date, date, text, text, text),
  public.admin_update_trip(text, text, text, date, date, text, text, text),
  public.admin_list_admins(), public.admin_add_admin(text), public.admin_remove_admin(uuid),
  public.admin_set_gear_list(text, jsonb), public.admin_set_trip_photo(text, text, text),
  public.set_trip_features(text, jsonb),
  public.post_anonymously(text, text), public.my_anon_post(uuid, text), public.board_extras(text),
  public.set_board_emails(text, boolean), public.program_dashboard(),
  public.admin_trip_people(text), public.admin_remove_member(uuid), public.admin_delete_trip(text)
  to authenticated;
grant execute on function public.board_email_batch(uuid) to service_role;

select 'Setup done. Next: run check.sql.' as result;
