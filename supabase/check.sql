-- =====================================================================
-- Handbook: check the "Log into your expedition" rules.
--
-- Run this after setup.sql: paste it into a NEW query in the SQL Editor and click Run.
-- It makes up a few people and two trips, tries everything they should and
-- shouldn't be able to do, then removes them. Nothing is left behind.
--
--   "All checks passed"  -> the rules work.
--   An error             -> copy the message and send it to Claude.
-- =====================================================================

do $$
declare
  u_vf  uuid := gen_random_uuid();
  u_p1  uuid := gen_random_uuid();
  u_p2  uuid := gen_random_uuid();
  u_out uuid := gen_random_uuid();
  u_b   uuid := gen_random_uuid();
  u_adm uuid := gen_random_uuid();
  u_g   uuid := gen_random_uuid();
  u_t   uuid := gen_random_uuid();  -- a test participant that super admins remove
  m_vf uuid; m_p1 uuid; m_p2 uuid; m_b uuid; m_adm uuid; m_g uuid; m_adm_a uuid; m_p2_new uuid;
  j jsonb; n int; ok boolean; i int; msg_id uuid; anon_id uuid;
begin
  -- Setup, as the dashboard would.
  insert into auth.users (id, email) values
    (u_vf,  'zz-vf@check.invalid'),  (u_p1, 'zz-p1@check.invalid'), (u_p2, 'zz-p2@check.invalid'),
    (u_out, 'zz-out@check.invalid'), (u_b,  'zz-b@check.invalid'), (u_adm, 'zz-adm@check.invalid'),
    (u_t,   'zz-t@check.invalid');
  insert into public.trips (id, expedition_id, code, staff_code, starts, name) values
    ('zz-check-a', 'zz-a', 'zz check a', 'zz check a staff', '2030-01-01', 'Check A'),
    ('zz-check-b', 'zz-b', 'ZZ-CHECK-B', 'ZZ-CHECK-B-STAFF', '2030-02-01', 'Check B');
  if ((select code from public.trips where id = 'zz-check-a') = 'ZZ-CHECK-A') is not true then raise exception 'Check failed: %', 'codes get tidied'; end if;

  -- Signed-in stranger: no trips, no people, no messages.
  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);
  begin
    perform 1 from public.trips; ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a stranger cannot read the trips table'; end if;
  if (public.my_trip() is null) is not true then raise exception 'Check failed: %', 'a stranger has no trip'; end if;
  if (public.find_trip_code('nope-nope') is null) is not true then raise exception 'Check failed: %', 'a wrong code finds nothing'; end if;

  -- Codes.
  j := public.find_trip_code('zz-check-a');
  if (j->>'role' = 'participant') is not true then raise exception 'Check failed: %', 'participant code is recognized'; end if;
  if (j::text not like '%STAFF%') is not true then raise exception 'Check failed: %', 'looking up a participant code never shows the staff code'; end if;
  j := public.find_trip_code(' zz check a staff ');
  if (j->>'role' = 'staff') is not true then raise exception 'Check failed: %', 'staff code is recognized (spacing and case ignored)'; end if;

  -- Joining.
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  m_vf := public.join_trip('ZZ-CHECK-A-STAFF', 'Sam Okafor', 'WG''27', 'vf', 'https://calendly.com/sam');
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  m_p1 := public.join_trip('ZZ-CHECK-A', 'Maya R.', 'C''28', 'vf', null, '{"bag":{"id":"x"}}');
  if ((select role from public.trip_members('zz-check-a') where id = m_p1) = 'participant') is not true then raise exception 'Check failed: %', 'a participant code can''t make you staff'; end if;
  if (public.join_trip('ZZ-CHECK-A', 'Maya again') = m_p1) is not true then raise exception 'Check failed: %', 'joining twice keeps one profile'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  m_p2 := public.join_trip('ZZ-CHECK-A', 'Ben Carter', '', null, null, '{"bag":{"id":"y"}}');
  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  m_b := public.join_trip('ZZ-CHECK-B', 'Other Trip');
  if (public.join_trip('WRONG-CODE', 'X') is null) is not true then raise exception 'Check failed: %', 'joining with a wrong code does nothing'; end if;
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if ((select count(*) from public.code_attempts where user_id = u_b) = 1) is not true then raise exception 'Check failed: %', 'a wrong code when joining counts toward the limit'; end if;

  -- What a participant sees.
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  j := public.my_trip();
  if (j->'trip'->>'code' = 'ZZ-CHECK-A' and j->'trip'->>'staffCode' is null) is not true then raise exception 'Check failed: %', 'participants see their trip code but not the staff code'; end if;
  select count(*) into n from public.trip_members('zz-check-a');
  if (n = 3) is not true then raise exception 'Check failed: %', 'participants see the whole crew'; end if;
  if ((select gear from public.trip_members('zz-check-a') where id = m_p2) is null) is not true then raise exception 'Check failed: %', 'participants can''t see each other''s gear'; end if;
  if ((select gear from public.trip_members('zz-check-a') where id = m_p1) ? 'bag') is not true then raise exception 'Check failed: %', 'participants see their own gear'; end if;
  if ((select booking_url from public.trip_members('zz-check-a') where id = m_vf) = 'https://calendly.com/sam') is not true then raise exception 'Check failed: %', 'participants see staff booking links'; end if;
  select count(*) into n from public.trip_members('zz-check-b');
  if (n = 0) is not true then raise exception 'Check failed: %', 'participants can''t see another trip''s crew'; end if;
  select count(*) into n from public.members;
  if (n = 1) is not true then raise exception 'Check failed: %', 'reading the members table directly shows only yourself'; end if;

  -- What a participant can change.
  update public.members set name = 'Maya Rao', role = 'vf',
    review = '{"status":"verified","note":"self-approved"}' where id = m_p1;
  if ((select name from public.members where id = m_p1) = 'Maya Rao') is not true then raise exception 'Check failed: %', 'you can rename yourself'; end if;
  if ((select role from public.members where id = m_p1) = 'participant') is not true then raise exception 'Check failed: %', 'you can''t make yourself staff'; end if;
  if ((select review from public.members where id = m_p1) is null) is not true then raise exception 'Check failed: %', 'you can''t verify your own gear'; end if;
  update public.members set name = 'Hacked' where id = m_p2;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'you can''t change someone else'; end if;

  -- Staff.
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  j := public.my_trip();
  if (j->'trip'->>'staffCode' = 'ZZ-CHECK-A-STAFF') is not true then raise exception 'Check failed: %', 'staff see the staff code'; end if;
  if ((select gear from public.trip_members('zz-check-a') where id = m_p2) ? 'bag') is not true then raise exception 'Check failed: %', 'staff see participants'' gear'; end if;
  update public.members set name = 'Renamed by staff',
    review = '{"status":"verified","note":"Looks good","byName":"Someone Else","gearSig":"abc"}' where id = m_p1;
  if ((select name from public.members where id = m_p1) = 'Maya Rao') is not true then raise exception 'Check failed: %', 'staff can''t rename participants'; end if;
  if ((select review->>'status' from public.members where id = m_p1) = 'verified') is not true then raise exception 'Check failed: %', 'staff can verify gear'; end if;
  if ((select review->>'byName' from public.members where id = m_p1) = 'Sam Okafor') is not true then raise exception 'Check failed: %', 'the check is signed with the real staff name'; end if;
  update public.members set review = '{"status":"partial","items":{"bag":{"s":"ok","sig":"a1","by":"Faker"},
      "x-wool-socks":{"s":"fix","note":"  Need 3 pairs. "},"tent":{"s":"ok"},"pad":{"s":"maybe"}}}' where id = m_p1;
  j := (select review->'items' from public.members where id = m_p1);
  if (j->'bag'->>'by' = 'Sam Okafor' and j->'bag'->>'sig' = 'a1' and j->'x-wool-socks'->>'note' = 'Need 3 pairs.'
      and not j ? 'tent' and not j ? 'pad' and j->'bag' ? 'at') is not true then raise exception 'Check failed: %', 'staff can check gear item by item, signed with their name'; end if;
  update public.members set review = '{"status":"verified","items":{"bag":{"s":"ok","sig":"a1"},"x-wool-socks":{"s":"ok"}}}' where id = m_p1;
  if ((select review->'items'->'x-wool-socks'->>'s' from public.members where id = m_p1) = 'ok'
      and (select review->>'status' from public.members where id = m_p1) = 'verified') is not true then raise exception 'Check failed: %', 'staff can mark every item OK'; end if;
  update public.members set review = '{"status":"verified"}' where id = m_b;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'staff can''t check gear on another trip'; end if;

  -- Turning sections off for a trip.
  j := public.set_trip_features('zz-check-a', '{"oneOnOne":false,"travel":true,"sneaky":false}');
  if (j = '{"oneOnOne":false}'::jsonb) is not true then raise exception 'Check failed: %', 'VFs can turn off 1-1s for their trip'; end if;
  begin
    perform public.set_trip_features('zz-check-b', '{"travel":false}'); ok := false;
  exception when others then ok := sqlerrm like '%Venture Fellows and super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'VFs can''t change another trip''s sections'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  if (public.my_trip('zz-check-a')->'trip'->'features' = '{"oneOnOne":false}'::jsonb) is not true then raise exception 'Check failed: %', 'participants see which sections are off'; end if;
  begin
    perform public.set_trip_features('zz-check-a', '{}'); ok := false;
  exception when others then ok := sqlerrm like '%Venture Fellows and super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'participants can''t turn sections on or off'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  -- (Two statements: a read in the same statement as the change wouldn't see it yet.)
  j := public.set_trip_features('zz-check-a', '{"oneOnOne":true}');
  if (j = '{}'::jsonb and not (public.my_trip('zz-check-a')->'trip' ? 'features')) is not true then raise exception 'Check failed: %', 'VFs can turn sections back on'; end if;

  -- Gear photos: participants add their own; only they and their trip's staff see them.
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  update public.members set gear_photos = jsonb_build_object(
      'bag', jsonb_build_object(
        'gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/bag-gear-1797425954184.jpg', 'at', '2026-12-16T10:00:00.000Z'),
        'tag', jsonb_build_object('path', 'zz-check-a/' || m_p2 || '/bag-tag-1797425954184.jpg')),
      'pad', jsonb_build_object('gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/bag-gear-1797425954184.jpg')),
      'tent', jsonb_build_object('gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/tent-gear-1797425954184.jpg')))
    where id = m_p1;
  j := (select gear_photos from public.trip_members('zz-check-a') where id = m_p1);
  if (j = jsonb_build_object('bag', jsonb_build_object('gear', jsonb_build_object(
        'path', 'zz-check-a/' || m_p1 || '/bag-gear-1797425954184.jpg', 'at', '2026-12-16T10:00:00.000Z')))) is not true then raise exception 'Check failed: %', 'participants can add photos of their own gear, and only from their own folder'; end if;
  update public.members set gear_photos = jsonb_build_object(
      'bag', jsonb_build_object('gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/bag-gear-1797425954184.jpg')),
      'x-wool-socks', jsonb_build_object(
        'gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/x-wool-socks-gear-1797425954185.jpg'),
        'tag', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/x-wool-socks-tag-1797425954185.jpg')),
      'x-Bad Key', jsonb_build_object('gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/x-Bad Key-gear-1797425954185.jpg')))
    where id = m_p1;
  j := (select gear_photos from public.trip_members('zz-check-a') where id = m_p1);
  if (j ? 'bag' and j->'x-wool-socks' = jsonb_build_object('gear', jsonb_build_object('path', 'zz-check-a/' || m_p1 || '/x-wool-socks-gear-1797425954185.jpg'))
      and not j ? 'x-Bad Key') is not true then raise exception 'Check failed: %', 'participants can add a photo of each packing list item'; end if;
  update public.members set gear_photos = '{"bag":{"gear":{"path":"x.jpg"}}}' where id = m_p2;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'participants can''t change someone else''s gear photos'; end if;
  if (public.can_use_gear_photo('zz-check-a/' || m_p1 || '/bag-gear-1.jpg', true)) is not true then raise exception 'Check failed: %', 'participants can upload to their own folder'; end if;
  if (public.can_use_gear_photo('zz-check-a/' || m_p2 || '/bag-gear-1.jpg', false)) is not false then raise exception 'Check failed: %', 'participants can''t see each other''s gear photos'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  if ((select gear_photos from public.trip_members('zz-check-a') where id = m_p1) is null) is not true then raise exception 'Check failed: %', 'the crew doesn''t see someone''s gear photos'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  if (public.can_use_gear_photo('zz-check-a/' || m_p1 || '/bag-gear-1.jpg', false)) is not false then raise exception 'Check failed: %', 'other trips can''t see gear photos'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  if ((select gear_photos from public.trip_members('zz-check-a') where id = m_p1) ? 'bag') is not true then raise exception 'Check failed: %', 'staff see participants'' gear photos'; end if;
  if (public.can_use_gear_photo('zz-check-a/' || m_p1 || '/bag-gear-1.jpg', false)) is not true then raise exception 'Check failed: %', 'staff can open participants'' gear photos'; end if;
  if (public.can_use_gear_photo('zz-check-a/' || m_p1 || '/bag-gear-1.jpg', true)) is not false then raise exception 'Check failed: %', 'staff can''t upload or delete participants'' gear photos'; end if;
  update public.members set gear_photos = null where id = m_p1;
  if ((select gear_photos from public.trip_members('zz-check-a') where id = m_p1) ? 'bag') is not true then raise exception 'Check failed: %', 'staff can''t remove participants'' gear photos'; end if;
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if ((select not public from storage.buckets where id = 'gear-photos')) is not true then raise exception 'Check failed: %', 'the gear-photos bucket exists and is private'; end if;
  if ((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'gear\_photos\_%') = 4) is not true then raise exception 'Check failed: %', 'gear photo storage has its rules'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);

  -- Messages.
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  insert into public.messages (trip_id, author_id, author_name, author_role, text)
    values ('zz-check-a', m_p1, 'Fake Name', 'vf', 'Hi crew');
  if ((select author_name from public.messages where trip_id = 'zz-check-a' and thread is null) = 'Maya Rao') is not true then raise exception 'Check failed: %', 'message names come from the server'; end if;
  insert into public.messages (trip_id, author_id, author_name, author_role, thread, text)
    values ('zz-check-a', m_p1, '', '', m_p1, 'Is my bag warm enough?');
  begin
    insert into public.messages (trip_id, author_id, author_name, author_role, thread, text)
      values ('zz-check-a', m_p1, '', '', m_p2, 'Snooping'); ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'you can''t post in someone else''s private thread'; end if;
  begin
    insert into public.messages (trip_id, author_id, author_name, author_role, text)
      values ('zz-check-a', m_vf, '', '', 'Pretending to be staff'); ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'you can''t post as someone else'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  select count(*) into n from public.messages;
  if (n = 1) is not true then raise exception 'Check failed: %', 'other participants see the board post but not the private thread'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  select count(*) into n from public.messages where thread = m_p1;
  if (n = 1) is not true then raise exception 'Check failed: %', 'staff see private threads'; end if;
  insert into public.messages (trip_id, author_id, author_name, author_role, thread, text)
    values ('zz-check-a', m_vf, '', '', m_p1, 'Borderline. Let''s talk at your 1-1.');

  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  select count(*) into n from public.messages;
  if (n = 0) is not true then raise exception 'Check failed: %', 'another trip sees none of these messages'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);
  select count(*) into n from public.messages;
  if (n = 0) is not true then raise exception 'Check failed: %', 'a stranger sees no messages'; end if;

  -- Editing and deleting messages: your own only.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  select id into msg_id from public.messages where trip_id = 'zz-check-a' and thread is null and author_id = m_p1;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  update public.messages set text = 'Edited by someone else' where id = msg_id;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'you can''t edit someone else''s message'; end if;
  delete from public.messages where id = msg_id;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'you can''t delete someone else''s message'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  update public.messages set text = 'Edited by staff' where id = msg_id;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'staff can''t edit a participant''s message'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  begin
    update public.messages set author_name = 'Someone else' where id = msg_id; ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'editing can change only the text'; end if;
  update public.messages set text = 'Hi crew!' where id = msg_id;
  if ((select text = 'Hi crew!' and edited_at is not null and author_name = 'Maya Rao' and thread is null
       from public.messages where id = msg_id)) is not true then raise exception 'Check failed: %', 'you can edit your own message, and it''s marked edited'; end if;
  delete from public.messages where trip_id = 'zz-check-a' and thread = m_p1 and author_id = m_p1;
  get diagnostics n = row_count;
  if (n = 1) is not true then raise exception 'Check failed: %', 'you can delete your own message'; end if;
  select count(*) into n from public.messages where thread = m_p1;
  if (n = 1) is not true then raise exception 'Check failed: %', 'deleting yours leaves staff replies in place'; end if;

  -- Anonymous board posts: participants only, and only super admins see who wrote them.
  anon_id := public.post_anonymously('zz-check-a', 'Is it ok to be nervous?');
  if ((select author_name = 'Anonymous' and author_id is null and anonymous and thread is null
       from public.messages where id = anon_id)) is not true then raise exception 'Check failed: %', 'anonymous posts don''t show who wrote them'; end if;
  if ((public.board_extras('zz-check-a')->'mine') ? anon_id::text) is not true then raise exception 'Check failed: %', 'you can tell which anonymous posts are yours'; end if;
  if (jsonb_typeof(public.board_extras('zz-check-a')->'authors') = 'null') is not true then raise exception 'Check failed: %', 'participants don''t see who wrote anonymous posts'; end if;
  begin
    select count(*) into n from public.message_authors; ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'nobody reads the anonymous authors list directly'; end if;
  update public.messages set text = 'Is it OK to be nervous?' where id = anon_id;
  get diagnostics n = row_count;
  if (n = 1) is not true then raise exception 'Check failed: %', 'you can edit your own anonymous post'; end if;
  insert into public.messages (trip_id, author_id, author_name, author_role, text, anonymous)
    values ('zz-check-a', m_p1, '', '', 'Sneaky', true);
  if ((select author_name = 'Maya Rao' and not anonymous from public.messages where trip_id = 'zz-check-a' and text = 'Sneaky')) is not true then raise exception 'Check failed: %', 'a post is anonymous only through post_anonymously'; end if;
  delete from public.messages where trip_id = 'zz-check-a' and text = 'Sneaky';
  begin
    perform public.post_anonymously('zz-check-b', 'Wrong trip'); ok := false;
  exception when others then ok := sqlerrm like '%Join this trip%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'you can''t post anonymously on another trip'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  if (jsonb_array_length(public.board_extras('zz-check-a')->'mine') = 0) is not true then raise exception 'Check failed: %', 'others don''t see the anonymous post as theirs'; end if;
  update public.messages set text = 'Edited by someone else' where id = anon_id;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'others can''t edit an anonymous post'; end if;
  perform public.set_board_emails('zz-check-a', false);
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  if (jsonb_typeof(public.board_extras('zz-check-a')->'authors') = 'null') is not true then raise exception 'Check failed: %', 'VFs don''t see who wrote anonymous posts'; end if;
  begin
    perform public.post_anonymously('zz-check-a', 'Staff in disguise'); ok := false;
  exception when others then ok := sqlerrm like '%Only participants%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'staff can''t post anonymously'; end if;
  begin
    perform public.board_email_batch(anon_id); ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'the website can''t ask for the email list'; end if;

  -- Board emails: once per post, to everyone on the trip who wants them, except the author.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  j := public.board_email_batch(anon_id);
  if (j->>'author' = 'Anonymous' and j->'to' ? 'zz-vf@check.invalid' and not j->'to' ? 'zz-p1@check.invalid'
      and not j->'to' ? 'zz-p2@check.invalid' and not j->'to' ? 'zz-b@check.invalid') is not true then raise exception 'Check failed: %', 'board emails go to the trip, minus the author and anyone who turned them off'; end if;
  if (public.board_email_batch(anon_id) is null) is not true then raise exception 'Check failed: %', 'each post is emailed once'; end if;
  if (public.board_email_batch((select id from public.messages where trip_id = 'zz-check-a' and thread = m_p1 limit 1)) is null) is not true then raise exception 'Check failed: %', 'private messages aren''t emailed'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  perform public.set_board_emails('zz-check-a', true);
  if ((select board_emails from public.trip_members('zz-check-a') where id = m_p2)) is not true then raise exception 'Check failed: %', 'you can turn board emails back on'; end if;

  -- Program dashboard: staff see the trips they're on; participants and strangers see none.
  if (jsonb_array_length(public.program_dashboard()) = 0) is not true then raise exception 'Check failed: %', 'participants don''t get the program dashboard'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  j := public.program_dashboard();
  if (jsonb_array_length(j) = 1 and j->0->'trip'->>'id' = 'zz-check-a' and not (j->0->'trip' ? 'code')
      and jsonb_array_length(j->0->'members') >= 3) is not true then raise exception 'Check failed: %', 'VFs see their own trip on the dashboard, without its codes'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);
  if (jsonb_array_length(public.program_dashboard()) = 0) is not true then raise exception 'Check failed: %', 'strangers get no dashboard'; end if;

  -- Super admins.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  insert into public.admins (user_id) values (u_adm);

  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  if (public.is_admin()) is not false then raise exception 'Check failed: %', 'a participant is not an admin'; end if;
  begin
    perform public.admin_trips(); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can list every trip'; end if;
  begin
    perform public.admin_add_trip('zz-new', 'ZZ-SNEAKY-1234', 'ZZ-SNEAKY-STAFF-1234', '2030-03-01', null); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can add trips'; end if;
  begin
    perform public.admin_delete_trip('zz-check-a'); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only super admins can delete trips'; end if;
  begin
    perform public.admin_update_trip('zz-check-a', 'ZZ-MINE-1234', 'ZZ-MINE-STAFF-1234', '2030-01-01', null); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can change codes'; end if;
  begin
    insert into public.admins (user_id) values (u_p1); ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'nobody can make themselves an admin'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  if (public.is_admin()) is not true then raise exception 'Check failed: %', 'an admin is an admin'; end if;
  -- Removing people from Manage trips, without joining the trip.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  insert into public.members (trip_id, user_id, name, role) values ('zz-check-b', u_t, 'Test Case', 'participant');
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  if ((select count(*) from jsonb_array_elements(public.admin_trip_people('zz-check-b')) x where x->>'name' = 'Test Case') = 1) is not true then raise exception 'Check failed: %', 'super admins see a trip''s people in Manage trips'; end if;
  perform public.admin_remove_member((select (x->>'id')::uuid from jsonb_array_elements(public.admin_trip_people('zz-check-b')) x where x->>'name' = 'Test Case' limit 1));
  if ((select count(*) from jsonb_array_elements(public.admin_trip_people('zz-check-b')) x where x->>'name' = 'Test Case') = 0) is not true then raise exception 'Check failed: %', 'super admins can remove someone without joining the trip'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.admin_trip_people('zz-check-a'); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only super admins list people from Manage trips'; end if;
  begin
    perform public.admin_remove_member(m_p2); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only super admins remove people from Manage trips'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  if ((select count(*) from jsonb_array_elements(public.program_dashboard()) x where x->'trip'->>'id' in ('zz-check-a', 'zz-check-b')) = 2) is not true then raise exception 'Check failed: %', 'super admins see every trip on the dashboard'; end if;
  if (jsonb_typeof(public.board_extras('zz-check-a')->'authors') is null) is not true then raise exception 'Check failed: %', 'admins who haven''t joined don''t see the board'; end if;
  select x into j from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-a';
  if (j->>'code' = 'ZZ-CHECK-A' and j->>'staffCode' = 'ZZ-CHECK-A-STAFF') is not true then raise exception 'Check failed: %', 'admins see every trip''s codes'; end if;
  if ((j->>'participants')::int = 2 and (j->>'staff')::int = 1) is not true then raise exception 'Check failed: %', 'admins see head counts'; end if;
  select count(*) into n from public.trip_members('zz-check-a');
  if (n = 0) is not true then raise exception 'Check failed: %', 'admins don''t see a trip''s people without joining it'; end if;
  select count(*) into n from public.messages;
  if (n = 0) is not true then raise exception 'Check failed: %', 'admins don''t see messages without joining'; end if;
  begin
    perform public.admin_add_trip('zz-new', 'PATAGONIA', 'ZZ-NEW-STAFF-1234', '2030-03-01', null); ok := false;
  exception when others then ok := sqlerrm like '%hard to guess%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'easy-to-guess codes are refused'; end if;
  begin
    perform public.admin_add_trip('zz-new', 'ZZ-CHECK-B-STAFF-9', 'zz check b staff 9', '2030-03-01', null); ok := false;
  exception when others then ok := sqlerrm like '%different%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'participant and staff codes must differ'; end if;
  begin
    update public.trips set staff_code = 'ZZ-CHECK-B-STAFF-9' where id = 'zz-check-b'; ok := false;
  exception when insufficient_privilege then ok := true;
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'admins change trips only through the checked functions'; end if;
  perform set_config('role', 'postgres', true);
  update public.trips set staff_code = 'ZZ-CHECK-B-STAFF-9' where id = 'zz-check-b';
  perform set_config('role', 'authenticated', true);
  begin
    perform public.admin_add_trip('zz-new', 'ZZ-CHECK-B-STAFF-9', 'ZZ-NEW-STAFF-1234', '2030-03-01', null); ok := false;
  exception when others then ok := sqlerrm like '%already used%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a new code can''t match another trip''s code'; end if;
  if (public.admin_add_trip('zz-new', 'zz new 1234', 'ZZ-NEW-STAFF-1234', '2030-03-01', '2030-03-08', 'New Trip', 'Somewhere', 'March 2030') = 'zz-new-2030') is not true then raise exception 'Check failed: %', 'admins can add a trip'; end if;
  if (public.admin_add_trip('zz-new', 'ZZ-NEW-5678', 'ZZ-NEW-STAFF-5678', '2030-09-01', null) = 'zz-new-2030-2') is not true then raise exception 'Check failed: %', 'a second trip of the same expedition gets its own id'; end if;
  perform public.admin_delete_trip('zz-new-2030-2');
  if (not exists (select 1 from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-new-2030-2')) is not true then raise exception 'Check failed: %', 'super admins can delete a trip'; end if;
  perform public.admin_update_trip('zz-check-a', 'ZZ-CHECK-A-NEW1', 'ZZ-CHECK-A-STAFF-NEW1', '2030-01-02', '2030-01-09');
  if ((select x->'fallback'->>'name' from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-a') = 'Check A') is not true then raise exception 'Check failed: %', 'changing codes leaves the name alone'; end if;

  -- Trips that aren't on the public list.
  begin
    perform public.admin_add_trip(null, 'ZZ-CUSTOM-1234', 'ZZ-CUSTOM-STAFF-1234', '2030-06-01', null, '  '); ok := false;
  exception when others then ok := sqlerrm like '%name%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a typed-in trip needs a name'; end if;
  if (public.admin_add_trip('', 'ZZ-CUSTOM-1234', 'ZZ-CUSTOM-STAFF-1234', '2030-06-01', '2030-06-07',
      'ZZ Custom Trek!', 'Somewhere, Utah', 'June 1-7, 2030') = 'custom-zz-custom-trek-2030') is not true then raise exception 'Check failed: %', 'admins can type in a trip that isn''t on the list'; end if;
  perform public.admin_update_trip('custom-zz-custom-trek-2030', 'ZZ-CUSTOM-1234', 'ZZ-CUSTOM-STAFF-1234', '2030-06-02', '2030-06-07',
    'ZZ Custom Trek', 'Moab, Utah', 'June 2-7, 2030');
  select x into j from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'custom-zz-custom-trek-2030';
  if (j->'fallback'->>'name' = 'ZZ Custom Trek' and j->'fallback'->>'location' = 'Moab, Utah' and j->>'starts' = '2030-06-02') is not true then raise exception 'Check failed: %', 'admins can change a typed-in trip''s name, place, and dates'; end if;

  -- Trip photos and gear lists.
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  if (public.set_trip_features('zz-check-b', '{"travel":false}') = '{"travel":false}'::jsonb
      and public.set_trip_features('zz-check-b', '{}') = '{}'::jsonb) is not true then raise exception 'Check failed: %', 'super admins can turn sections off on any trip'; end if;
  j := public.admin_set_gear_list('zz-check-a', '{"items":["pack","bag","bag","rope"],"coldestTempF":25,"tripLengthNights":4,
    "terrain":"backpacking","rainLikelihood":"regular","headlampUse":"camp","note":"  Bring poles. ",
    "extras":["  Swimsuit ","","Swimsuit","Passport"],"sneaky":"x"}');
  if (j->'items' = '["bag","pack"]'::jsonb and j->'extras' = '["Swimsuit","Passport"]'::jsonb and j->>'note' = 'Bring poles.'
      and (j->>'coldestTempF')::int = 25 and not j ? 'sneaky' and j ? 'at') is not true then raise exception 'Check failed: %', 'admins can set a trip''s gear list, and it gets tidied'; end if;
  begin
    perform public.admin_set_gear_list('zz-check-a', '{"items":["bag"],"coldestTempF":25,"tripLengthNights":4,"terrain":"moon","rainLikelihood":"regular","headlampUse":"camp"}'); ok := false;
  exception when others then ok := sqlerrm like '%terrain%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a gear list needs real conditions'; end if;
  j := public.admin_set_trip_photo('zz-check-a', 'zz-check-a/cover-123.jpg', ' Photo: Me ');
  if (j->>'path' = 'zz-check-a/cover-123.jpg' and j->>'credit' = 'Photo: Me') is not true then raise exception 'Check failed: %', 'admins can set a trip''s photo'; end if;
  begin
    perform public.admin_set_trip_photo('zz-check-a', 'zz-check-b/cover.jpg'); ok := false;
  exception when others then ok := sqlerrm like '%couldn''t be saved%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a trip''s photo must be in its own folder'; end if;
  begin
    perform public.admin_set_trip_photo('zz-check-a', 'zz-check-a/../x.jpg'); ok := false;
  exception when others then ok := sqlerrm like '%couldn''t be saved%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'photo paths are checked'; end if;
  select x into j from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-a';
  if (j->'gearList'->'items' = '["bag","pack"]'::jsonb and j->'photo'->>'path' = 'zz-check-a/cover-123.jpg') is not true then raise exception 'Check failed: %', 'admins see each trip''s photo and gear list'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  j := public.my_trip('zz-check-a');
  if (j->'trip'->'gearList'->'extras' = '["Swimsuit","Passport"]'::jsonb and j->'trip'->'photo'->>'path' = 'zz-check-a/cover-123.jpg') is not true then raise exception 'Check failed: %', 'people on the trip see its gear list and photo'; end if;
  begin
    perform public.admin_set_gear_list('zz-check-a', null); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can change a gear list'; end if;
  begin
    perform public.admin_set_trip_photo('zz-check-a', ''); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can change a photo'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);
  j := public.find_trip_code('ZZ-CHECK-A-NEW1');
  if (j->>'role' = 'participant' and not (j->'trip' ? 'gearList')) is not true then raise exception 'Check failed: %', 'a gear list isn''t shown before joining'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  if (public.admin_set_gear_list('zz-check-a', null) is null and public.admin_set_trip_photo('zz-check-a', null) is null) is not true then raise exception 'Check failed: %', 'admins can go back to the estimate and the site''s photo'; end if;
  if ((select x->>'gearList' from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-a') is null) is not true then raise exception 'Check failed: %', 'going back clears the gear list'; end if;
  j := public.admin_set_gear_list('zz-check-a', jsonb_build_object('items', '[]'::jsonb, 'coldestTempF', 20, 'tripLengthNights', 4,
    'terrain', 'light', 'rainLikelihood', 'regular', 'headlampUse', 'camp',
    'extras', (select jsonb_agg(g.k || ' ' || repeat('x', 190)) from generate_series(1, 60) as g(k))));
  if (jsonb_array_length(j->'extras') = 60 and length(j->'extras'->>0) = 192) is not true then raise exception 'Check failed: %', 'a packing list can have 60 lines of up to 200 characters'; end if;
  begin
    perform public.admin_set_gear_list('zz-check-a', jsonb_build_object('items', '[]'::jsonb, 'coldestTempF', 20, 'tripLengthNights', 4,
      'terrain', 'light', 'rainLikelihood', 'regular', 'headlampUse', 'camp',
      'extras', (select jsonb_agg('item ' || g.k) from generate_series(1, 61) as g(k)))); ok := false;
  exception when others then ok := sqlerrm like '%60 lines%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'a packing list is capped at 60 lines'; end if;
  perform public.admin_set_gear_list('zz-check-a', null);
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if ((select public from storage.buckets where id = 'trip-photos')) is not true then raise exception 'Check failed: %', 'the trip-photos bucket exists and is public'; end if;
  if ((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'trip_photos_admin_%') = 4) is not true then raise exception 'Check failed: %', 'only admins can upload trip photos'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);

  -- Adding and removing admins.
  begin
    perform public.admin_add_admin('nobody-here@check.invalid'); ok := false;
  exception when others then ok := sqlerrm like '%No account%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'adding an admin needs an existing account'; end if;
  j := public.admin_add_admin(' ZZ-VF@Check.Invalid ');
  -- (Looks for the made-up person rather than counting, since real admins may exist too.)
  if (exists (select 1 from jsonb_array_elements(j) x where (x->>'userId')::uuid = u_vf)) is not true then raise exception 'Check failed: %', 'admins can add an admin by email (any case)'; end if;
  begin
    perform public.admin_remove_admin(u_adm); ok := false;
  exception when others then ok := sqlerrm like '%yourself%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'admins can''t remove themselves'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  if (public.is_admin()) is not true then raise exception 'Check failed: %', 'a newly added admin is an admin'; end if;
  if ((select count(*) from jsonb_array_elements(public.admin_list_admins()) x where (x->>'you')::boolean) = 1) is not true then raise exception 'Check failed: %', 'the admin list marks you'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.admin_add_admin('zz-p1@check.invalid'); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can add admins'; end if;
  begin
    perform public.admin_list_admins(); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can see who the admins are'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  j := public.admin_remove_admin(u_vf);
  if (not exists (select 1 from jsonb_array_elements(j) x where (x->>'userId')::uuid = u_vf)) is not true then raise exception 'Check failed: %', 'admins can remove another admin'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  if (public.is_admin()) is not false then raise exception 'Check failed: %', 'a removed admin is no longer an admin'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  if (public.find_trip_code('ZZ-NEW-1234')->'trip'->>'id' = 'zz-new-2030') is not true then raise exception 'Check failed: %', 'a new trip''s code works right away'; end if;
  if (public.find_trip_code('ZZ-CHECK-A') is null) is not true then raise exception 'Check failed: %', 'an old code stops working once changed'; end if;
  if (public.find_trip_code('zz check a new1')->>'role' = 'participant') is not true then raise exception 'Check failed: %', 'the changed code works'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  j := public.my_trip();
  if (j->'trip'->>'id' = 'zz-check-a' and j->'trip'->>'code' = 'ZZ-CHECK-A-NEW1') is not true then raise exception 'Check failed: %', 'people stay on a trip when its code changes, and see the new code'; end if;

  -- Flights: your own, staff see all, crew only if you share.
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  update public.members set travel_shared = false, travel =
    '{"arrive":{"flight":" LA 533 ","airport":"PMC","date":"2030-01-01","time":"09:40","seat":"12A"},"depart":{"date":"soon"},"junk":1}'
    where id = m_p1;
  j := (select travel from public.trip_members('zz-check-a') where id = m_p1);
  if (j->'arrive'->>'flight' = 'LA 533' and j->'arrive'->>'time' = '09:40') is not true then raise exception 'Check failed: %', 'you see your own flights'; end if;
  if (j->'arrive' ? 'seat' or j ? 'junk' or j ? 'depart') is not false then raise exception 'Check failed: %', 'flights keep only the expected fields'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  if ((select travel from public.trip_members('zz-check-a') where id = m_p1) is null) is not true then raise exception 'Check failed: %', 'the crew can''t see flights you haven''t shared'; end if;
  update public.members set travel = '{"arrive":{"flight":"X"}}' where id = m_p1;
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'you can''t change someone else''s flights'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  if ((select travel->'arrive'->>'flight' from public.trip_members('zz-check-a') where id = m_p1) = 'LA 533') is not true then raise exception 'Check failed: %', 'staff see everyone''s flights'; end if;
  update public.members set travel = '{"arrive":{"flight":"STAFF EDIT"}}', travel_shared = true where id = m_p1;
  if ((select travel->'arrive'->>'flight' from public.trip_members('zz-check-a') where id = m_p1) = 'LA 533'
      and (select travel_shared from public.trip_members('zz-check-a') where id = m_p1) = false) is not true then raise exception 'Check failed: %', 'staff can''t change someone''s flights or sharing'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  update public.members set travel_shared = true where id = m_p1;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  if ((select travel->'arrive'->>'flight' from public.trip_members('zz-check-a') where id = m_p1) = 'LA 533') is not true then raise exception 'Check failed: %', 'the crew sees flights you share'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  select count(*) into n from public.trip_members('zz-check-a');
  if (n = 0) is not true then raise exception 'Check failed: %', 'another trip sees none of these flights'; end if;

  -- Trip info: staff of that trip only, signed with their real name.
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.set_trip_info('zz-check-a', '{"notes":"hi"}'); ok := false;
  exception when others then ok := sqlerrm like '%staff%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'participants can''t change trip info'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  j := public.set_trip_info('zz-check-a', '{"meetPlace":"  PMC arrivals  ","notes":"Bring snacks","byName":"Fake","extra":"x"}');
  if (j->>'meetPlace' = 'PMC arrivals' and j->>'byName' = 'Sam Okafor' and not j ? 'extra') is not true then raise exception 'Check failed: %', 'trip info is tidied and signed with the real staff name'; end if;
  begin
    perform public.set_trip_info('zz-check-b', '{"notes":"x"}'); ok := false;
  exception when others then ok := sqlerrm like '%staff%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'staff can''t change another trip''s info'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  if (public.my_trip()->'trip'->'info'->>'notes' = 'Bring snacks') is not true then raise exception 'Check failed: %', 'participants see their trip info'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);
  if (public.find_trip_code('ZZ-CHECK-A-NEW1')->'trip' ? 'info') is not false then raise exception 'Check failed: %', 'looking up a code doesn''t show trip info'; end if;

  -- Admins joining trips as "WLV admin".
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.admin_join_trip('zz-check-b', 'Not An Admin'); ok := false;
  exception when others then ok := sqlerrm like '%super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'only admins can join trips from Manage trips'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  m_adm := public.admin_join_trip('zz-check-b', 'Wes Admin');
  if ((select role from public.trip_members('zz-check-b') where id = m_adm) = 'admin') is not true then raise exception 'Check failed: %', 'an admin joins as WLV admin'; end if;
  if (public.admin_join_trip('zz-check-b', 'Again') = m_adm) is not true then raise exception 'Check failed: %', 'joining twice keeps one profile'; end if;
  if ((select gear from public.trip_members('zz-check-b') where id = m_b) is not null) is not true then raise exception 'Check failed: %', 'an admin on a trip sees what staff see'; end if;
  if (public.set_trip_info('zz-check-b', '{"notes":"From WLV"}')->>'byName' = 'Wes Admin') is not true then raise exception 'Check failed: %', 'an admin on a trip can edit its trip info'; end if;
  update public.members set role = 'vf' where id = m_adm;
  if ((select role from public.trip_members('zz-check-b') where id = m_adm) = 'admin') is not true then raise exception 'Check failed: %', 'an admin can''t change their own role'; end if;
  if (((select x from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-b')->>'staff')::int = 0) is not true then raise exception 'Check failed: %', 'admins aren''t counted as trip staff'; end if;
  if (((select x from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-b')->>'joined')::boolean) is not true then raise exception 'Check failed: %', 'Manage trips shows which trips you''ve joined'; end if;
  if ((select x from jsonb_array_elements(public.admin_trips()) x where x->>'id' = 'zz-check-b')->>'joinedAs' = 'admin') is not true then raise exception 'Check failed: %', 'Manage trips shows how you joined'; end if;
  n := public.admin_join_all('Wes Admin');
  if (exists (select 1 from jsonb_array_elements(public.my_trips()) x where x->'trip'->>'id' = 'zz-check-a')) is not true then raise exception 'Check failed: %', 'join all adds current trips'; end if;
  if (public.my_trip('zz-check-b')->'trip'->>'id' = 'zz-check-b' and public.my_trip('zz-check-a')->'trip'->>'id' = 'zz-check-a') is not true then raise exception 'Check failed: %', 'you can open any trip you''re on'; end if;
  if (public.my_trip('not-a-trip-of-mine') is not null) is not true then raise exception 'Check failed: %', 'opening a trip you''re not on falls back to one you are on'; end if;
  perform public.admin_leave_trip('zz-check-b');
  if (not exists (select 1 from jsonb_array_elements(public.my_trips()) x where x->'trip'->>'id' = 'zz-check-b')) is not true then raise exception 'Check failed: %', 'an admin can leave a trip'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.admin_leave_trip('zz-check-a'); ok := false;
  exception when others then ok := sqlerrm like '%admin%';
  end;
  if (ok and (select count(*) from public.trip_members('zz-check-a') where id = m_p1) = 1) is not true then raise exception 'Check failed: %', 'only admin memberships can be left this way'; end if;
  if ((select count(*) from jsonb_array_elements(public.my_trips())) = 1) is not true then raise exception 'Check failed: %', 'my trips lists only your own'; end if;
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  insert into public.admins (user_id, added_by) values (u_vf, u_adm) on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  perform public.admin_join_trip('zz-check-b', 'Sam as admin');
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  perform public.admin_remove_admin(u_vf);
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if ((select count(*) from public.members where user_id = u_vf and role = 'admin') = 0 and (select count(*) from public.members where user_id = u_vf) = 1) is not true then raise exception 'Check failed: %', 'removing an admin takes them off trips they joined as admin, and nothing else'; end if;

  -- Managing people: super admins on the trip manage anyone; VFs manage participants and guides.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  insert into auth.users (id, email) values (u_g, 'zz-g@check.invalid');
  insert into public.members (trip_id, user_id, name, role) values ('zz-check-a', u_g, 'Gia Guide', 'guide') returning id into m_g;
  select id into m_adm_a from public.members where trip_id = 'zz-check-a' and user_id = u_adm;
  perform set_config('request.jwt.claims', json_build_object('sub', u_g)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.set_trip_features('zz-check-a', '{"travel":false}'); ok := false;
  exception when others then ok := sqlerrm like '%Venture Fellows and super admins%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'guides can''t turn sections on or off'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p2)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.manage_remove_member(m_p1); ok := false;
  exception when others then ok := sqlerrm like '%can''t manage%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'participants can''t remove people'; end if;
  begin
    perform public.manage_update_member(m_p1, 'Renamed'); ok := false;
  exception when others then ok := sqlerrm like '%can''t manage%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'participants can''t rename people'; end if;
  insert into public.messages (trip_id, author_id, author_name, author_role, text) values ('zz-check-a', m_p2, '', '', 'Off-topic post');
  perform set_config('request.jwt.claims', json_build_object('sub', u_b)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.manage_remove_member(m_p1); ok := false;
  exception when others then ok := sqlerrm like '%can''t manage%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'someone from another trip can''t remove people'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  perform public.manage_update_member(m_p2, '  Ben C.  ', 'Fixed about', null);
  if ((select name from public.trip_members('zz-check-a') where id = m_p2) = 'Ben C.' and (select about from public.trip_members('zz-check-a') where id = m_p2) = 'Fixed about') is not true then raise exception 'Check failed: %', 'VFs can fix a participant''s name and about'; end if;
  perform public.manage_update_member(m_p2, null, null, 'guide');
  if ((select role from public.trip_members('zz-check-a') where id = m_p2) = 'guide') is not true then raise exception 'Check failed: %', 'VFs can change a participant''s role'; end if;
  perform public.manage_update_member(m_p2, null, null, 'participant');
  if ((select role from public.trip_members('zz-check-a') where id = m_p2) = 'participant') is not true then raise exception 'Check failed: %', 'VFs can change it back'; end if;
  begin
    perform public.manage_update_member(m_vf, 'Me'); ok := false;
  exception when others then ok := sqlerrm like '%yourself%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'nobody can manage themselves'; end if;
  begin
    perform public.manage_update_member(m_adm_a, 'Not admin'); ok := false;
  exception when others then ok := sqlerrm like '%can''t manage%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'VFs can''t manage WLV admins'; end if;
  begin
    perform public.manage_update_member(m_p2, null, null, 'admin'); ok := false;
  exception when others then ok := sqlerrm like '%Pick participant%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'nobody can make someone an admin'; end if;
  update public.members set name = 'Sneaky' where id = m_p2;
  if ((select name from public.trip_members('zz-check-a') where id = m_p2) = 'Ben C.') is not true then raise exception 'Check failed: %', 'renaming still has to go through the checked route'; end if;
  delete from public.messages where trip_id = 'zz-check-a' and text = 'Off-topic post';
  get diagnostics n = row_count;
  if (n = 1) is not true then raise exception 'Check failed: %', 'VFs can delete a participant''s message'; end if;
  perform public.manage_remove_member(m_g);
  if (not exists (select 1 from public.trip_members('zz-check-a') where id = m_g)) is not true then raise exception 'Check failed: %', 'VFs can remove a guide'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  insert into public.messages (trip_id, author_id, author_name, author_role, text) values ('zz-check-a', m_adm_a, '', '', 'Admin note');
  if (public.board_extras('zz-check-a')->'authors'->>anon_id::text = 'Maya Rao') is not true then raise exception 'Check failed: %', 'super admins on the trip see who wrote an anonymous post'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  delete from public.messages where trip_id = 'zz-check-a' and text = 'Admin note';
  get diagnostics n = row_count;
  if (n = 0) is not true then raise exception 'Check failed: %', 'VFs can''t delete an admin''s message'; end if;
  begin
    perform public.manage_remove_member(m_adm_a); ok := false;
  exception when others then ok := sqlerrm like '%can''t manage%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'VFs can''t remove a WLV admin'; end if;
  insert into public.messages (trip_id, author_id, author_name, author_role, text) values ('zz-check-a', m_vf, '', '', 'VF post');
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  delete from public.messages where trip_id = 'zz-check-a' and text = 'VF post';
  get diagnostics n = row_count;
  if (n = 1) is not true then raise exception 'Check failed: %', 'admins can delete a VF''s message'; end if;
  perform public.manage_update_member(m_vf, null, null, 'guide');
  if ((select role from public.trip_members('zz-check-a') where id = m_vf) = 'guide') is not true then raise exception 'Check failed: %', 'admins can change a VF''s role'; end if;
  perform public.manage_update_member(m_vf, null, null, 'vf');
  perform public.manage_remove_member(m_p1);
  if (not exists (select 1 from public.trip_members('zz-check-a') where id = m_p1)) is not true then raise exception 'Check failed: %', 'admins can remove a participant'; end if;
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if ((select count(*) from public.messages where thread = m_p1) = 0) is not true then raise exception 'Check failed: %', 'removing someone deletes their private thread'; end if;
  if (exists (select 1 from public.messages where trip_id = 'zz-check-a' and thread is null and author_name = 'Maya Rao' and author_id is null)) is not true then raise exception 'Check failed: %', 'their board posts stay under their name'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_p1)::text, true), set_config('role', 'authenticated', true);
  if (public.my_trip() is null) is not true then raise exception 'Check failed: %', 'a removed person loses access to the trip'; end if;
  m_p2_new := public.join_trip('ZZ-CHECK-A-NEW1', 'Maya again');
  if (m_p2_new is not null and (select gear from public.trip_members('zz-check-a') where id = m_p2_new) = '{}'::jsonb) is not true then raise exception 'Check failed: %', 'a removed person can rejoin, starting fresh'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_adm)::text, true), set_config('role', 'authenticated', true);
  begin
    perform public.manage_remove_member(m_adm_a); ok := false;
  exception when others then ok := sqlerrm like '%yourself%';
  end;
  if (ok) is not true then raise exception 'Check failed: %', 'admins can''t remove themselves this way'; end if;
  perform public.admin_leave_trip('zz-check-a');
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  if (exists (select 1 from public.messages where trip_id = 'zz-check-a' and text = 'Admin note' and author_id is null)) is not true then raise exception 'Check failed: %', 'an admin who posted can still leave, and the post stays'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_vf)::text, true), set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_out)::text, true), set_config('role', 'authenticated', true);

  -- Code guessing is limited.
  for i in 1..10 loop perform public.find_trip_code('guess-' || i); end loop;
  if (public.find_trip_code('ZZ-CHECK-A')->>'error' = 'too_many') is not true then raise exception 'Check failed: %', 'too many wrong codes locks guessing'; end if;

  -- Clean up.
  perform set_config('request.jwt.claims', '', true), set_config('role', 'postgres', true);
  delete from public.trips where id in ('zz-check-a', 'zz-check-b', 'zz-new-2030', 'zz-new-2030-2', 'custom-zz-custom-trek-2030');
  delete from auth.users where id in (u_vf, u_p1, u_p2, u_out, u_b, u_adm, u_g, u_t);
end $$;

select 'All checks passed' as result;
