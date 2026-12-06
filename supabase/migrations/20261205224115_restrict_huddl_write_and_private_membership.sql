-- Route event writes through the checked creation and editing RPCs.
CREATE OR REPLACE FUNCTION public.create_sport_event(p_title text, p_description text, p_starts_at timestamp with time zone, p_location_name text, p_capacity integer, p_visibility text, p_sport_id uuid, p_skill_level_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_event_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if p_title is null or btrim(p_title) = '' then raise exception 'Event title is required'; end if;
  if p_starts_at is null or not isfinite(p_starts_at) or p_starts_at <= now() then raise exception 'Choose a start time in the future'; end if;
  if p_location_name is null or btrim(p_location_name) = '' then raise exception 'Event location is required'; end if;
  if p_capacity is null or p_capacity < 2 or p_capacity > 1000 then raise exception 'Capacity must be between 2 and 1000'; end if;
  if p_visibility is null or p_visibility not in ('public', 'private') then raise exception 'Invalid visibility'; end if;
  if not exists (select 1 from public.sports where id = p_sport_id and enabled) then raise exception 'Invalid sport'; end if;
  if not exists (select 1 from public.skill_levels where code = p_skill_level_code) then raise exception 'Invalid skill level'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'Complete your profile before creating an event'; end if;

  insert into public.events (
    event_type_code, host_id, title, description, starts_at,
    location_name, capacity, visibility, status
  )
  values (
    'sport', auth.uid(), btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_starts_at, btrim(p_location_name), p_capacity,
    p_visibility, 'upcoming'
  )
  returning id into v_event_id;

  insert into public.event_sports (event_id, sport_id, skill_level_code)
  values (v_event_id, p_sport_id, p_skill_level_code);

  -- The events AFTER INSERT trigger already adds the host to event_members.
  return v_event_id;
end;
$$;

alter function public.create_esports_event(text, text, timestamptz, text, integer, text, uuid, text, text, text, integer)
  security definer set search_path = '';

revoke insert, update, delete on public.events, public.event_sports, public.event_esports,
  public.event_gatherings, public.event_teams, public.event_team_members
  from public, anon, authenticated;

drop policy if exists events_insert_hosted on public.events;
drop policy if exists events_update_host on public.events;
drop policy if exists events_delete_host on public.events;
drop policy if exists event_sports_insert_host on public.event_sports;
drop policy if exists event_sports_update_host on public.event_sports;
drop policy if exists event_sports_delete_host on public.event_sports;
drop policy if exists event_esports_insert_host on public.event_esports;
drop policy if exists event_esports_update_host on public.event_esports;
drop policy if exists event_esports_delete_host on public.event_esports;
drop policy if exists event_gatherings_insert_host on public.event_gatherings;
drop policy if exists event_gatherings_update_host on public.event_gatherings;
drop policy if exists event_gatherings_delete_host on public.event_gatherings;
drop policy if exists event_teams_insert_host on public.event_teams;
drop policy if exists event_teams_update_host on public.event_teams;
drop policy if exists event_teams_delete_host on public.event_teams;
drop policy if exists event_team_members_insert_self_or_host on public.event_team_members;
drop policy if exists event_team_members_delete_self_or_host on public.event_team_members;
drop policy if exists event_members_insert on public.event_members;
drop policy if exists event_members_update_host on public.event_members;
drop policy if exists event_members_delete_self_or_host on public.event_members;

-- The existing UPDATE policy restricts the row to its recipient.
revoke update on public.notifications from public, anon, authenticated;
grant update (read) on public.notifications to authenticated;

drop policy if exists event_members_select on public.event_members;
create policy event_members_select on public.event_members
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.is_event_host(event_id)
  or private.is_event_member(event_id)
  or private.is_public_event(event_id)
);
drop function private.is_event_host_member(uuid, uuid);

-- Preserve player counts for private previews without disclosing member identities.
drop function public.get_discoverable_events();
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
language sql
stable
security definer
set search_path = ''
as $function$
  select e.id, e.event_type_code,
         case when e.visibility = 'public' or e.host_id = auth.uid()
                   or exists (select 1 from public.event_members em
                              where em.event_id = e.id and em.user_id = auth.uid())
              then e.host_id else null end,
         e.title,
         case when e.visibility = 'public' or e.host_id = auth.uid()
                   or exists (select 1 from public.event_members em
                              where em.event_id = e.id and em.user_id = auth.uid())
              then e.description else null end,
         e.starts_at,
         case when e.visibility = 'public' or e.host_id = auth.uid()
                   or exists (select 1 from public.event_members em
                              where em.event_id = e.id and em.user_id = auth.uid())
              then e.location_name else null end,
         e.capacity, e.visibility, e.status, e.host_rated_at,
         (select count(*)::integer from public.event_members m where m.event_id = e.id)
  from public.events e
  where auth.uid() is not null
    and e.event_type_code in ('sport', 'esports')
    and e.status in ('upcoming', 'full') and e.starts_at > now()
  order by e.starts_at asc
  limit 100;
$function$;


revoke all on function public.get_discoverable_events() from public, anon;
grant execute on function public.get_discoverable_events() to authenticated;
