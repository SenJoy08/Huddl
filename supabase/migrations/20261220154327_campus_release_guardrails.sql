-- Harden future function grants while retaining explicitly granted database APIs.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- Discovery is the public projection. The event table and the realtime stream
-- expose only the fields needed for lifecycle refreshes.
revoke select (title, capacity, event_type_code, created_at, updated_at, host_rated_at)
  on public.events from authenticated;
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then
    alter publication supabase_realtime drop table public.events;
    alter publication supabase_realtime add table public.events
      (id, starts_at, visibility, status);
  end if;
end;
$$;

alter policy event_sports_select on public.event_sports using (
  private.is_event_host(event_id) or private.is_event_member(event_id)
  or (private.is_public_event(event_id) and private.is_discoverable_event(event_id))
);
alter policy event_esports_select on public.event_esports using (
  private.is_event_host(event_id) or private.is_event_member(event_id)
  or (private.is_public_event(event_id) and private.is_discoverable_event(event_id))
);

create index events_discovery_cursor_idx on public.events (starts_at, id)
where status in ('upcoming', 'full') and event_type_code in ('sport', 'esports');

create function public.get_discoverable_events_page(
  p_after_starts_at timestamptz default null, p_after_id uuid default null,
  p_search text default null, p_sport text default null, p_game uuid default null,
  p_esports boolean default false, p_skill text default null,
  p_from timestamptz default null, p_to timestamptz default null,
  p_full boolean default null
)
returns table (
  id uuid,
  event_type_code text,
  host_id uuid,
  title text,
  description text,
  starts_at timestamptz,
  location_name text,
  capacity integer,
  visibility text,
  status text,
  host_rated_at timestamptz,
  member_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id,
         case when access.details then e.event_type_code else 'private' end,
         case when access.details then e.host_id end,
         case when access.details then e.title else 'Private game' end,
         case when access.details then e.description end,
         e.starts_at,
         case when access.details then e.location_name end,
         case when access.details then e.capacity end,
         e.visibility, e.status,
         case when access.details then e.host_rated_at end,
         case when access.details then (select count(*)::integer from public.event_members m where m.event_id=e.id) end
  from public.events e
  cross join lateral (select e.visibility='public' or e.host_id=(select auth.uid())
    or private.is_event_member(e.id) as details) access
  left join public.event_sports es on es.event_id=e.id and access.details
  left join public.sports s on s.id=es.sport_id
  left join public.event_esports ee on ee.event_id=e.id and access.details
  left join public.esports_games g on g.id=ee.game_id
  left join public.skill_levels skill on skill.code=coalesce(es.skill_level_code,ee.skill_level_code)
  left join public.profiles host on host.id=e.host_id and access.details
  where (select auth.uid()) is not null
    and e.event_type_code in ('sport','esports')
    and e.status in ('upcoming','full') and e.starts_at>now()
    and ((p_after_starts_at is null and p_after_id is null)
         or (e.starts_at,e.id)>(p_after_starts_at,p_after_id))
    and (p_from is null or e.starts_at>=p_from)
    and (p_to is null or e.starts_at<p_to)
    and (p_full is null or (e.status='full')=p_full)
    and (p_sport is null or s.name=p_sport)
    and (p_game is null or ee.game_id=p_game)
    and (not p_esports or g.id is not null)
    and (p_skill is null or skill.name=p_skill)
    and (nullif(btrim(p_search),'') is null or strpos(lower(concat_ws(' ',
      case when access.details then e.title end,
      case when access.details then e.location_name end,
      case when access.details then e.description end,
      host.display_name,s.name,g.name,case when not access.details then 'Private game' end
    )),lower(left(btrim(p_search),200)))>0)
  order by e.starts_at,e.id
  limit 30;
$$;
revoke all on function public.get_discoverable_events_page(timestamptz,uuid,text,text,uuid,boolean,text,timestamptz,timestamptz,boolean) from public, anon;
grant execute on function public.get_discoverable_events_page(timestamptz,uuid,text,text,uuid,boolean,text,timestamptz,timestamptz,boolean) to authenticated;

create or replace function public.get_discoverable_events()
returns table (
  id uuid,
  event_type_code text,
  host_id uuid,
  title text,
  description text,
  starts_at timestamptz,
  location_name text,
  capacity integer,
  visibility text,
  status text,
  host_rated_at timestamptz,
  member_count integer
)
language sql stable security invoker set search_path = ''
as $$ select * from public.get_discoverable_events_page() $$;

create or replace function public.get_event_esports_previews(p_event_ids uuid[])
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
    select (e.visibility = 'public' and private.is_discoverable_event(e.id))
      or e.host_id = (select auth.uid())
      or private.is_event_member(e.id) as has_details
  ) access
  where (select auth.uid()) is not null
    and m.event_id = any(p_event_ids)
    and access.has_details;
$$;

create or replace function public.notify_event_join_request_changes()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $function$
declare
  v_actor_name text;
  v_host_id uuid;
  v_event_title text;
begin
  if tg_op = 'INSERT' then
    select e.host_id, e.title
    into v_host_id, v_event_title
    from public.events e
    where e.id = new.event_id;

    select coalesce(nullif(display_name, ''), 'Someone')
    into v_actor_name
    from public.profiles
    where id = new.user_id;

    if new.status = 'pending' then
      perform public.create_notification(
        v_host_id,
        new.user_id,
        'event_join_request_received',
        v_actor_name || ' wants to join ' || coalesce(v_event_title, 'your event') || '.',
        new.event_id,
        null
      );
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    select e.host_id, e.title
    into v_host_id, v_event_title
    from public.events e
    where e.id = new.event_id;

    if new.status = 'accepted' then
      perform public.create_notification(
        new.user_id,
        v_host_id,
        'event_join_request_accepted',
        'Your request to join ' || coalesce(v_event_title, 'the event') || ' was accepted.',
        new.event_id,
        null
      );
    elsif new.status = 'declined' then
      perform public.create_notification(
        new.user_id,
        v_host_id,
        'event_join_request_declined',
        'Your request to join a private game was declined.',
        new.event_id,
        null
      );
    end if;
  end if;

  return new;
end;
$function$;

update public.notifications set message = 'Your request to join a private game was declined.'
where type = 'event_join_request_declined' and message <> 'Your request to join a private game was declined.';

create or replace function private.get_public_player_stats_internal(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $function$
declare
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = p_user_id
  ) then
    raise exception 'Player profile not found';
  end if;

  with completed_events as (
    select distinct e.id, e.host_id
    from public.events e
    join public.event_members em on em.event_id = e.id
    where em.user_id = p_user_id
      and e.status = 'completed'
  ),
  received_ratings as (
    select r.score
    from public.ratings r
    join completed_events ce on ce.id = r.event_id
    join public.event_members rater on rater.event_id=r.event_id and rater.user_id=r.rater_id
    join public.event_members ratee on ratee.event_id=r.event_id and ratee.user_id=r.ratee_id
    where r.ratee_id = p_user_id
      and rater.showed_up is true and ratee.showed_up is true
      and r.showed_up = true
      and r.score is not null
  ),
  attendance_rows as (
    select em.showed_up
    from public.event_members em
    join completed_events ce on ce.id = em.event_id
    where em.user_id = p_user_id
      and em.showed_up is not null
  ),
  activity_names as (
    select ce.id, s.name
    from completed_events ce
    join public.event_sports es on es.event_id = ce.id
    join public.sports s on s.id = es.sport_id
    union all
    select ce.id, eg.name
    from completed_events ce
    join public.event_esports ee on ee.event_id = ce.id
    join public.esports_games eg on eg.id = ee.game_id
  ),
  sports_breakdown as (
    select name, count(distinct id)::int as games
    from activity_names
    group by name
    order by games desc, name
  )
  select jsonb_build_object(
    'games', (select count(*)::int from completed_events),
    'hosted', (select count(*)::int from completed_events where host_id = p_user_id),
    'rating', (select round(avg(score)::numeric, 1) from received_ratings),
    'ratingCount', (select count(*)::int from received_ratings),
    'attendance', (
      select case
        when count(*) = 0 then null
        else round(avg(case when showed_up then 100.0 else 0.0 end))::int
      end
      from attendance_rows
    ),
    'sports', coalesce(
      (select jsonb_agg(jsonb_build_object('name', name, 'games', games))
       from sports_breakdown),
      '[]'::jsonb
    )
  )
  into v_result;

  return v_result;
end;
$function$;;

create or replace function public.complete_onboarding(p_preferences jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  nickname text;
  handle_base text;
begin
  if caller is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_preferences) is distinct from 'array'
     or p_preferences = '[]'::jsonb then
    raise exception 'Choose at least one sport' using errcode = '22023';
  end if;

  select coalesce(nullif(btrim(raw_user_meta_data ->> 'display_name'), ''),
                  nullif(btrim(raw_user_meta_data ->> 'name'), ''),
                  split_part(coalesce(email, 'Player'), '@', 1))
  into strict nickname from auth.users where id = caller;

  insert into public.profiles (id, display_name, bio)
  values (caller, nickname, 'Always down for a game.')
  on conflict (id) do nothing;

  perform public.save_profile_sports(p_preferences);

  handle_base := coalesce(nullif(left(regexp_replace(lower(nickname), '[^a-z0-9]+', '', 'g'), 18), ''),
                          'player' || left(caller::text, 6));
  if length(handle_base) < 2 then handle_base := 'player' || left(caller::text, 8); end if;
  begin
    update public.profiles set handle = '@' || handle_base
    where id = caller and handle is null;
  exception when unique_violation then
    update public.profiles set handle = '@' || left(handle_base, 11) || '_' || left(caller::text, 6)
    where id = caller and handle is null;
  end;

  insert into public.notification_preferences (user_id)
  values (caller)
  on conflict (user_id) do nothing;
end;
$$;

-- Existing handles stay intact. Validate changes at the same boundary as uniqueness.
create function private.enforce_profile_handle() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.handle is not null and new.handle !~ '^@[a-z0-9_]{2,18}$'
     and (tg_op = 'INSERT' or new.handle is distinct from old.handle) then
    raise exception 'Use 2-18 lowercase letters, numbers or underscores after @.' using errcode = '23514';
  end if;
  if new.handle is not null and exists (
    select 1 from public.profiles p
    where p.id <> new.id and lower(btrim(p.handle)) = new.handle
  ) then
    raise unique_violation using message = 'That handle is already in use.';
  end if;
  return new;
end;
$$;
create index profiles_handle_lookup_idx on public.profiles (lower(btrim(handle)));
revoke all on function private.enforce_profile_handle() from public, anon, authenticated;
create trigger profiles_handle_format before insert or update of handle on public.profiles
for each row execute function private.enforce_profile_handle();

create index event_messages_sender_created_idx on public.event_messages (sender_id, created_at desc);
create function private.limit_event_message_rate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(27101, pg_catalog.hashtext(new.sender_id::text));
  if (select count(*) from public.event_messages where sender_id=new.sender_id
      and created_at >= clock_timestamp() - interval '1 minute') >= 20 then
    raise exception 'Chat is sending too quickly. Try again shortly.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_event_message_rate() from public, anon, authenticated;
create trigger event_messages_rate_limit before insert on public.event_messages
for each row execute function private.limit_event_message_rate();

create function private.limit_declined_request_reopen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status='declined' and new.status='pending'
     and old.decided_at > clock_timestamp() - interval '24 hours' then
    raise exception 'Please wait before requesting again.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_declined_request_reopen() from public, anon, authenticated;
create trigger friend_request_reopen_limit before update of status on public.friend_requests
for each row execute function private.limit_declined_request_reopen();
create trigger event_request_reopen_limit before update of status on public.event_join_requests
for each row execute function private.limit_declined_request_reopen();

create or replace function public.send_friend_request(p_receiver_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_catalog
as $function$
declare
  v_sender uuid := auth.uid();
  v_status text;
begin
  if v_sender is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  if p_receiver_id is null or p_receiver_id = v_sender then raise exception 'Choose another player'; end if;
  perform pg_advisory_xact_lock(27102, hashtext(least(v_sender,p_receiver_id)::text || greatest(v_sender,p_receiver_id)::text));
  if not exists (select 1 from public.profiles where id = p_receiver_id) then raise exception 'Player not found'; end if;
  if exists (select 1 from public.friendships where user_a = least(v_sender, p_receiver_id) and user_b = greatest(v_sender, p_receiver_id)) then return 'already_friend'; end if;
  if exists (select 1 from public.friend_requests where sender_id = p_receiver_id and receiver_id = v_sender and status = 'pending') then return 'incoming_pending'; end if;

  select status into v_status from public.friend_requests
  where sender_id = v_sender and receiver_id = p_receiver_id;
  if found and v_status = 'pending' then return 'already_pending'; end if;
  if found and v_status = 'accepted' then
    insert into public.friendships(user_a, user_b)
    values (least(v_sender, p_receiver_id), greatest(v_sender, p_receiver_id))
    on conflict do nothing;
    return 'already_friend';
  end if;

  insert into public.friend_requests(sender_id, receiver_id, status, decided_at)
  values (v_sender, p_receiver_id, 'pending', null)
  on conflict (sender_id, receiver_id) do update
    set status = case when public.friend_requests.status in ('declined', 'cancelled') then 'pending' else public.friend_requests.status end,
        decided_at = case when public.friend_requests.status in ('declined', 'cancelled') then null else public.friend_requests.decided_at end
  returning status into v_status;
  return case when v_status = 'pending' then 'sent' else v_status end;
end;
$function$;
