-- Realtime does not evaluate RLS on DELETE. Several Huddl primary keys include
-- private user IDs. Event and friendship RPCs already emit related row updates.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime set (publish = 'insert, update');

    if exists (select 1 from pg_catalog.pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events') then
      alter publication supabase_realtime drop table public.events;
      alter publication supabase_realtime add table public.events (
        id, event_type_code, title, starts_at, capacity, visibility, status, created_at, updated_at, host_rated_at
      );
    end if;

    if exists (select 1 from pg_catalog.pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime drop table public.notifications;
      alter publication supabase_realtime add table public.notifications (
        id, recipient_id, type, event_id, friend_request_id, message, read, created_at
      );
    end if;

    if exists (select 1 from pg_catalog.pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'event_esports') then
      alter publication supabase_realtime drop table public.event_esports;
      alter publication supabase_realtime add table public.event_esports (
        event_id, game_id, skill_level_code
      );
    end if;
  end if;
end;
$$;

-- Actor IDs in historical rejection notifications may identify a private host.
revoke select on public.notifications from public, anon, authenticated;
grant select (id, recipient_id, type, event_id, friend_request_id, message, read, created_at)
  on public.notifications to authenticated;

-- Preview keeps the esports catalogue fields. User-entered text is only shared
-- on public events and with authorized members/hosts.
revoke select on public.event_esports from public, anon, authenticated;
grant select (event_id, game_id, skill_level_code) on public.event_esports to authenticated;

create function public.get_event_esports_previews(p_event_ids uuid[])
returns table (event_id uuid, game_id uuid, skill_level_code text, platform text, game_mode text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.event_id, m.game_id, m.skill_level_code,
         case when access.has_details then m.platform end,
         case when access.has_details then m.game_mode end
  from public.event_esports m
  join public.events e on e.id = m.event_id
  cross join lateral (
    select e.visibility = 'public'
      or e.host_id = (select auth.uid())
      or private.is_event_member(e.id) as has_details
  ) access
  where (select auth.uid()) is not null
    and m.event_id = any(p_event_ids)
    and (e.host_id = (select auth.uid()) or private.is_event_member(e.id)
         or private.is_discoverable_event(e.id) or private.has_event_join_request(e.id));
$$;
revoke all on function public.get_event_esports_previews(uuid[]) from public, anon;
grant execute on function public.get_event_esports_previews(uuid[]) to authenticated;

drop policy if exists event_gatherings_select on public.event_gatherings;
create policy event_gatherings_select on public.event_gatherings for select to authenticated
using (private.is_public_event(event_id) or private.is_event_host(event_id) or private.is_event_member(event_id));

drop policy if exists event_teams_select on public.event_teams;
create policy event_teams_select on public.event_teams for select to authenticated
using (private.is_event_host(event_id) or private.is_event_member(event_id));

drop policy if exists event_join_requests_insert_self on public.event_join_requests;
drop policy if exists event_join_requests_update_host_only on public.event_join_requests;
drop policy if exists event_messages_update_sender on public.event_messages;
drop policy if exists event_messages_delete_sender_or_host on public.event_messages;
drop policy if exists ratings_insert_rater on public.ratings;
drop policy if exists ratings_update_rater on public.ratings;
drop policy if exists ratings_delete_rater on public.ratings;

revoke insert, update, delete on public.notification_preferences from public, anon, authenticated;
drop policy if exists notification_preferences_insert_own on public.notification_preferences;
drop policy if exists notification_preferences_update_own on public.notification_preferences;
drop policy if exists notification_preferences_delete_own on public.notification_preferences;

create or replace function public.enforce_future_start_for_active_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('upcoming', 'full') and (not isfinite(new.starts_at) or new.starts_at <= now()) then
    raise exception 'Active events must start at a finite time in the future' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Bind the sender and all message metadata to this checked RPC.
create or replace function public.send_event_message(p_event_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  message_id uuid;
begin
  if caller is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_body is null or length(btrim(p_body)) not between 1 and 2000 then
    raise exception 'Messages must contain 1 to 2000 characters' using errcode = '22023';
  end if;

  -- Serialize with event transitions and the membership RPCs.
  perform 1 from public.events e
  where e.id = p_event_id and e.status in ('upcoming', 'full')
  for share;
  if not found or not exists (
    select 1 from public.event_members m where m.event_id = p_event_id and m.user_id = caller
  ) then
    raise exception 'You cannot chat in this event' using errcode = '42501';
  end if;

  insert into public.event_messages (event_id, sender_id, body)
  values (p_event_id, caller, btrim(p_body))
  returning id into message_id;
  return message_id;
end;
$$;
revoke all on function public.send_event_message(uuid, text) from public, anon;
grant execute on function public.send_event_message(uuid, text) to authenticated;
revoke insert, update, delete on public.event_messages from public, anon, authenticated;
drop policy if exists event_messages_insert_member on public.event_messages;

-- Lock the event, verify the submitted roster, then perform all ratings and the
-- host completion marker in the same transaction using the checked routines.
create function public.submit_event_ratings(p_event_id uuid, p_ratings jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  event_host uuid;
  entry record;
  player_count integer;
begin
  if caller is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_ratings) is distinct from 'array' then
    raise exception 'Ratings must be an array' using errcode = '22023';
  end if;

  select e.host_id into event_host from public.events e
  where e.id = p_event_id and e.status = 'completed'
  for update;
  if not found or not exists (
    select 1 from public.event_members m where m.event_id = p_event_id and m.user_id = caller
  ) then
    raise exception 'Only members of a completed event can rate players' using errcode = '42501';
  end if;

  select count(*)::integer into player_count from public.event_members m
  where m.event_id = p_event_id and m.user_id <> caller;
  if jsonb_array_length(p_ratings) <> player_count or player_count <> (
    select count(distinct item.ratee_id)
    from jsonb_to_recordset(p_ratings) as item(ratee_id uuid)
  ) then
    raise exception 'Provide one rating for each other member' using errcode = '22023';
  end if;

  for entry in
    select * from jsonb_to_recordset(p_ratings)
      as item(ratee_id uuid, score integer, showed_up boolean, skill_match boolean, note text)
  loop
    perform public.submit_rating(p_event_id, entry.ratee_id, entry.score, entry.showed_up, entry.skill_match, entry.note);
  end loop;

  if event_host = caller then
    perform public.mark_host_ratings_complete(p_event_id);
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.submit_event_ratings(uuid, jsonb) from public, anon;
grant execute on function public.submit_event_ratings(uuid, jsonb) to authenticated;
revoke execute on function public.submit_rating(uuid, uuid, integer, boolean, boolean, text) from public, anon, authenticated;
revoke execute on function public.mark_host_ratings_complete(uuid) from public, anon, authenticated;
