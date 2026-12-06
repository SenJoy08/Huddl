alter table public.profiles add column sports_setup_complete boolean not null default false;

update public.profiles p
set sports_setup_complete = true
where exists (select 1 from public.profile_sports s where s.profile_id = p.id);

-- Keep the onboarding marker writable only through the validated save.
revoke update on public.profiles from public, anon, authenticated;
grant update (display_name, handle, bio, phone, contact_visibility, avatar_path)
  on public.profiles to authenticated;
revoke insert on public.profiles from public, anon, authenticated;

create or replace function private.get_own_contact_profile()
returns jsonb
language sql
security definer
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'phone', p.phone,
    'contact_visibility', p.contact_visibility,
    'sports_setup_complete', p.sports_setup_complete
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

create function public.save_profile_sports(p_preferences jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  sport_ids uuid[];
  skill_codes text[];
begin
  if caller is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_preferences) is distinct from 'array' then
    raise exception 'Sports preferences must be an array' using errcode = '22023';
  end if;

  -- Serialize all replacements, including requests with an empty selection.
  perform 1 from public.profiles where id = caller for update;
  if not found then
    raise exception 'Profile not found' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_preferences) as item(value)
    where case when jsonb_typeof(item.value) = 'object' then
      jsonb_typeof(item.value -> 'sport') is distinct from 'string'
      or jsonb_typeof(item.value -> 'skill') is distinct from 'string'
      or item.value - 'sport' - 'skill' <> '{}'::jsonb
    else true end
  ) then
    raise exception 'Each preference requires a sport and skill' using errcode = '22023';
  end if;

  select coalesce(array_agg(s.id order by item.ordinality), '{}'::uuid[]),
         coalesce(array_agg(l.code order by item.ordinality), '{}'::text[])
  into sport_ids, skill_codes
  from jsonb_array_elements(p_preferences) with ordinality as item(value, ordinality)
  join public.sports s on s.name = item.value ->> 'sport' and s.enabled
  join public.skill_levels l on l.name = item.value ->> 'skill';

  if cardinality(sport_ids) <> jsonb_array_length(p_preferences)
     or cardinality(sport_ids) <> (select count(distinct id) from unnest(sport_ids) as sport(id)) then
    raise exception 'Choose valid sports and skill levels without duplicates' using errcode = '22023';
  end if;

  insert into public.profile_sports as saved (profile_id, sport_id, skill_level_code)
  select caller, sport_ids[i], skill_codes[i]
  from generate_subscripts(sport_ids, 1) as idx(i)
  on conflict (profile_id, sport_id) do update
  set skill_level_code = excluded.skill_level_code
  where saved.skill_level_code is distinct from excluded.skill_level_code;

  delete from public.profile_sports
  where profile_id = caller and sport_id <> all (sport_ids);

  if cardinality(sport_ids) > 0 then
    update public.profiles set sports_setup_complete = true
    where id = caller and not sports_setup_complete;
  end if;
end;
$$;

revoke all on function public.save_profile_sports(jsonb) from public, anon;
grant execute on function public.save_profile_sports(jsonb) to authenticated;
revoke insert, update, delete on public.profile_sports from public, anon, authenticated;
drop policy if exists profile_sports_insert_own on public.profile_sports;
drop policy if exists profile_sports_update_own on public.profile_sports;
drop policy if exists profile_sports_delete_own on public.profile_sports;

-- The signup trigger normally creates both rows. Fill missing legacy rows,
-- preserving existing names, bios, handles and notification preferences.
create function public.complete_onboarding(p_preferences jsonb)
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

revoke all on function public.complete_onboarding(jsonb) from public, anon;
grant execute on function public.complete_onboarding(jsonb) to authenticated;
