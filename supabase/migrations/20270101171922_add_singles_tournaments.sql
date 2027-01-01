-- Hosted singles reuse event membership while keeping bracket data out of the public API.
create table private.tournaments (
  event_id uuid primary key references public.events(id) on delete cascade,
  host_plays boolean not null,
  state text not null default 'registration' check (state in ('registration', 'in_progress', 'completed')),
  players jsonb not null default '[]',
  matches jsonb not null default '[]'
);
alter table private.tournaments enable row level security;
revoke all on private.tournaments from public, anon, authenticated;

create function public.create_singles_tournament(
  p_title text, p_description text, p_starts_at timestamptz, p_location_name text,
  p_capacity integer, p_visibility text, p_sport_id uuid, p_skill_level_code text,
  p_host_plays boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_capacity is null or p_capacity not between 2 and 32 or p_host_plays is null then
    raise exception 'Choose a player limit between 2 and 32';
  end if;
  v_id := public.create_sport_event(p_title, p_description, p_starts_at, p_location_name,
    p_capacity + case when p_host_plays then 0 else 1 end, p_visibility, p_sport_id, p_skill_level_code);
  insert into private.tournaments(event_id, host_plays) values (v_id, p_host_plays);
  return v_id;
end;
$$;

create function public.get_tournament_badges(p_event_ids uuid[])
returns table(event_id uuid, state text, host_plays boolean)
language sql stable security definer set search_path = '' as $$
  select t.event_id, t.state, t.host_plays
  from private.tournaments t join public.events e on e.id = t.event_id
  where (select auth.uid()) is not null and e.id = any(p_event_ids)
    and ((e.visibility = 'public' and e.status in ('upcoming', 'full') and e.starts_at > now())
      or exists (select 1 from public.event_members m where m.event_id = e.id and m.user_id = (select auth.uid())));
$$;

create function public.get_my_tournaments()
returns table(event_id uuid, title text, state text, is_host boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.title, case when e.status = 'cancelled' then 'cancelled' else t.state end,
         e.host_id = (select auth.uid())
  from public.event_members m join public.events e on e.id = m.event_id
  join private.tournaments t on t.event_id = e.id
  where m.user_id = (select auth.uid())
  order by e.starts_at desc, e.id;
$$;

create function public.set_tournament_host_plays(p_event_id uuid, p_host_plays boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
  v_tournament private.tournaments%rowtype;
  v_capacity integer;
  v_members integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));
  select * into v_event from public.events where id = p_event_id for update;
  if auth.uid() is null or v_event.host_id is distinct from auth.uid() then
    raise exception 'Only the host can change their playing status' using errcode = '42501';
  end if;
  select * into v_tournament from private.tournaments where event_id = p_event_id;
  if not found or v_tournament.state <> 'registration' or v_event.status not in ('upcoming','full') then
    raise exception 'The draw has already closed';
  end if;
  if p_host_plays is null then raise exception 'Choose whether you are playing'; end if;
  if v_tournament.host_plays = p_host_plays then return; end if;
  v_capacity := v_event.capacity + case when p_host_plays then -1 else 1 end;
  select count(*) into v_members from public.event_members where event_id = p_event_id;
  if v_members > v_capacity then raise exception 'Free a player spot before joining the draw'; end if;
  update private.tournaments set host_plays = p_host_plays where event_id = p_event_id;
  update public.events set capacity = v_capacity, updated_at = now() where id = p_event_id;
  if v_event.starts_at > now() then
    update public.events set status = case when v_members = v_capacity then 'full' else 'upcoming' end
    where id = p_event_id;
  end if;
end;
$$;

create function public.get_tournament(p_event_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_at', e.starts_at,
    'state', case when e.status = 'cancelled' then 'cancelled' else t.state end,
    'is_host', e.host_id = (select auth.uid()), 'host_plays', t.host_plays,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', roster.id,
                   'name', coalesce(p.display_name, 'Former player')) order by roster.position), '[]')
      from (
        select m.user_id as id, row_number() over (order by m.user_id) as position
        from public.event_members m
        where t.state = 'registration' and m.event_id = e.id and (t.host_plays or m.user_id <> e.host_id)
        union all
        select item::uuid, position from jsonb_array_elements_text(
          case when t.state <> 'registration' then t.players else '[]'::jsonb end
        ) with ordinality as entries(item, position)
      ) roster left join public.profiles p on p.id = roster.id),
    'matches', t.matches)
  from private.tournaments t join public.events e on e.id = t.event_id
  where e.id = p_event_id
    and exists (select 1 from public.event_members m where m.event_id = e.id and m.user_id = (select auth.uid()));
$$;

-- Join, leave and the draw take the same event lock. Cascades still clean up accounts and events.
create function private.guard_tournament_registration()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    v_id := old.event_id;
  else
    v_id := new.event_id;
  end if;
  if exists (select 1 from private.tournaments where event_id = v_id) then
    perform 1 from public.events where id = v_id for update;
    if exists (select 1 from private.tournaments where event_id = v_id and state <> 'registration') then
      raise exception 'Tournament registration is closed';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger tournament_membership_guard before insert or delete on public.event_members
for each row execute function private.guard_tournament_registration();
create trigger tournament_request_guard before insert on public.event_join_requests
for each row execute function private.guard_tournament_registration();

create function private.guard_tournament_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tournament private.tournaments%rowtype;
begin
  select * into v_tournament from private.tournaments where event_id = new.id;
  if not found then return new; end if;
  if (new.capacity - (case when v_tournament.host_plays then 0 else 1 end)) not between 2 and 32 then
    raise exception 'Choose a player limit between 2 and 32';
  end if;
  if new.status = 'completed' and v_tournament.state <> 'completed' then
    raise exception 'Finish the bracket to complete this tournament';
  end if;
  if v_tournament.state <> 'registration' and
    (new.capacity, new.starts_at, new.location_name, new.visibility, new.title, new.description)
      is distinct from (old.capacity, old.starts_at, old.location_name, old.visibility, old.title, old.description) then
    raise exception 'Event details are locked after the draw';
  end if;
  return new;
end;
$$;
create trigger tournament_event_guard before update on public.events
for each row execute function private.guard_tournament_event();

create function private.guard_tournament_sport()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.sport_id, new.skill_level_code) is distinct from (old.sport_id, old.skill_level_code)
    and exists (select 1 from private.tournaments where event_id = new.event_id and state <> 'registration') then
    raise exception 'The sport and skill level are locked after the draw';
  end if;
  return new;
end;
$$;
create trigger tournament_sport_guard before update on public.event_sports
for each row execute function private.guard_tournament_sport();

-- Each match is identified by its round and slot. The next match has half the number of slots.
create function private.advance_tournament_match(p_matches jsonb, p_round integer, p_slot integer, p_winner uuid)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when (item->>'round')::integer = p_round + 1 and (item->>'slot')::integer = p_slot / 2
      then jsonb_set(item, array[case when p_slot % 2 = 0 then 'a' else 'b' end], to_jsonb(p_winner))
      else item end order by position), '[]')
  from jsonb_array_elements(p_matches) with ordinality as matches(item, position);
$$;

create function public.start_tournament(p_event_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
  v_tournament private.tournaments%rowtype;
  v_players uuid[];
  v_matches jsonb := '[]';
  v_round integer := 0;
  v_slots integer := 1;
  v_opening_slots integer;
  v_a uuid;
  v_b uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_event_id::text, 0));
  select * into v_event from public.events where id = p_event_id for update;
  if auth.uid() is null or v_event.host_id is distinct from auth.uid() then
    raise exception 'Only the host can start this tournament' using errcode = '42501';
  end if;
  select * into v_tournament from private.tournaments where event_id = p_event_id;
  if not found or v_event.status not in ('upcoming','full') then raise exception 'Tournament unavailable'; end if;
  if v_tournament.state = 'in_progress' then return; end if;
  if v_tournament.state <> 'registration' then raise exception 'The tournament has ended'; end if;

  select array_agg(m.user_id order by random()) into v_players from public.event_members m
  where m.event_id = p_event_id and (v_tournament.host_plays or m.user_id <> v_event.host_id);
  if coalesce(cardinality(v_players), 0) not between 2 and 32 then
    raise exception 'At least two confirmed players are needed';
  end if;
  while v_slots * 2 < cardinality(v_players) loop v_slots := v_slots * 2; end loop;
  v_opening_slots := v_slots;
  loop
    for i in 0..v_slots - 1 loop
      v_a := case when v_round = 0 then v_players[i + 1] end;
      v_b := case when v_round = 0 then v_players[i + 1 + v_opening_slots] end;
      v_matches := v_matches || jsonb_build_array(jsonb_build_object(
        'round', v_round, 'slot', i, 'a', v_a, 'b', v_b,
        'winner', case when v_round = 0 and v_b is null then v_a end,
        'bye', v_round = 0 and v_b is null, 'score', null));
    end loop;
    exit when v_slots = 1;
    v_slots := v_slots / 2;
    v_round := v_round + 1;
  end loop;
  for i in 0..v_opening_slots - 1 loop
    if v_players[i + 1 + v_opening_slots] is null then
      v_matches := private.advance_tournament_match(v_matches, 0, i, v_players[i + 1]);
    end if;
  end loop;
  update private.tournaments set state = 'in_progress', players = to_jsonb(v_players), matches = v_matches
  where event_id = p_event_id;
  update public.event_join_requests set status = 'declined', decided_at = now()
  where event_id = p_event_id and status = 'pending';
end;
$$;

create function public.record_tournament_result(
  p_event_id uuid, p_round integer, p_slot integer, p_winner uuid, p_score text,
  p_expected_winner uuid default null, p_expected_score text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
  v_tournament private.tournaments%rowtype;
  v_match jsonb;
  v_next jsonb;
  v_index integer;
  v_matches jsonb;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if auth.uid() is null or v_event.host_id is distinct from auth.uid() then
    raise exception 'Only the host can record results' using errcode = '42501';
  end if;
  select * into v_tournament from private.tournaments where event_id = p_event_id;
  if not found or v_tournament.state = 'registration' or v_event.status = 'cancelled' then
    raise exception 'This tournament cannot accept results';
  end if;
  select item, (position - 1)::integer into v_match, v_index
  from jsonb_array_elements(v_tournament.matches) with ordinality as matches(item, position)
  where (item->>'round')::integer = p_round and (item->>'slot')::integer = p_slot;
  if v_match is null or v_match->>'b' is null or v_match->>'a' is null or p_winner is null
      or p_winner::text not in (v_match->>'a', v_match->>'b') then
    raise exception 'Choose a player from a ready match';
  end if;
  p_score := nullif(btrim(p_score), '');
  if char_length(p_score) > 80 then raise exception 'Score must be 80 characters or fewer'; end if;
  if v_match->>'winner' = p_winner::text and v_match->>'score' is not distinct from p_score then return; end if;
  if v_match->>'winner' is distinct from p_expected_winner::text
     or v_match->>'score' is distinct from p_expected_score then
    raise exception 'The result changed. Refresh the bracket and try again.';
  end if;
  if v_event.starts_at > now() then raise exception 'Results open at the event start time'; end if;

  select item into v_next from jsonb_array_elements(v_tournament.matches) as matches(item)
  where (item->>'round')::integer = p_round + 1 and (item->>'slot')::integer = p_slot / 2;
  if v_next->>'winner' is not null then raise exception 'The next match already has a result'; end if;

  v_matches := jsonb_set(v_tournament.matches, array[v_index::text],
    v_match || jsonb_build_object('winner', p_winner, 'score', p_score));
  if v_next is not null then
    v_matches := private.advance_tournament_match(v_matches, p_round, p_slot, p_winner);
  end if;
  update private.tournaments set matches = v_matches,
    state = case when v_next is null then 'completed' else state end where event_id = p_event_id;
  if v_next is null and v_event.status <> 'completed' then
    update public.events set status = 'completed', updated_at = now() where id = p_event_id;
  end if;
end;
$$;

revoke execute on function private.guard_tournament_registration(), private.guard_tournament_event(), private.guard_tournament_sport(),
  private.advance_tournament_match(jsonb, integer, integer, uuid) from public, anon, authenticated;
revoke execute on function public.create_singles_tournament(text, text, timestamptz, text, integer, text, uuid, text, boolean),
  public.get_tournament_badges(uuid[]), public.get_my_tournaments(), public.get_tournament(uuid), public.set_tournament_host_plays(uuid, boolean),
  public.start_tournament(uuid), public.record_tournament_result(uuid, integer, integer, uuid, text, uuid, text) from public, anon;
grant execute on function public.create_singles_tournament(text, text, timestamptz, text, integer, text, uuid, text, boolean),
  public.get_tournament_badges(uuid[]), public.get_my_tournaments(), public.get_tournament(uuid), public.set_tournament_host_plays(uuid, boolean),
  public.start_tournament(uuid), public.record_tournament_result(uuid, integer, integer, uuid, text, uuid, text) to authenticated;
