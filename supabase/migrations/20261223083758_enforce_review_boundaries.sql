-- Validate new writes while leaving historical values available for repair.
create function private.validate_profile_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.display_name is distinct from old.display_name then
    if new.display_name !~ '[^[:space:]]' or char_length(new.display_name) > 120 then
      raise exception 'Display name must contain 1 to 120 characters' using errcode = '23514';
    end if;
  end if;
  if (tg_op = 'INSERT' or new.bio is distinct from old.bio) and char_length(new.bio) > 1000 then
    raise exception 'Bio must be 1000 characters or fewer' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.phone is distinct from old.phone) and char_length(new.phone) > 40 then
    raise exception 'Phone number must be 40 characters or fewer' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.avatar_path is distinct from old.avatar_path) and char_length(new.avatar_path) > 512 then
    raise exception 'Avatar path must be 512 characters or fewer' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger profiles_validate_text before insert or update of display_name, bio, phone, avatar_path
on public.profiles for each row execute function private.validate_profile_text();

create function private.validate_event_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.title is distinct from old.title)
     and (new.title !~ '[^[:space:]]' or char_length(new.title) > 120) then
    raise exception 'Event title must contain 1 to 120 characters' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description) and char_length(new.description) > 2000 then
    raise exception 'Event description must be 2000 characters or fewer' using errcode = '23514';
  end if;
  if new.event_type_code in ('sport', 'esports')
     and (new.location_name is null or new.location_name !~ '[^[:space:]]') then
    raise exception 'Event location is required' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.location_name is distinct from old.location_name) and char_length(new.location_name) > 200 then
    raise exception 'Event location must be 200 characters or fewer' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger events_validate_text before insert or update of title, description, location_name
on public.events for each row execute function private.validate_event_text();

create function private.validate_esports_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.platform is distinct from old.platform) and char_length(new.platform) > 80 then
    raise exception 'Platform must be 80 characters or fewer' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.game_mode is distinct from old.game_mode) and char_length(new.game_mode) > 80 then
    raise exception 'Game mode must be 80 characters or fewer' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger event_esports_validate_text before insert or update of platform, game_mode
on public.event_esports for each row execute function private.validate_esports_text();

create function private.validate_enabled_event_sport() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.sports where id = new.sport_id and enabled) then
    raise exception 'Selected sport is unavailable' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger event_sports_require_enabled before insert or update of sport_id
on public.event_sports for each row execute function private.validate_enabled_event_sport();

-- Raw ratings are for restoring the caller's own draft. Public stats remain aggregate.
drop policy if exists ratings_select_event_participant on public.ratings;
create policy ratings_select_own_submission on public.ratings for select to authenticated
using (rater_id = (select auth.uid()));

-- Avatars are not an app feature yet. Existing objects remain readable/deletable.
drop policy if exists avatars_insert_own on storage.objects;
drop policy if exists avatars_update_own on storage.objects;

create function public.search_players(p_query text)
returns table (id uuid, name text, handle text, sports text, relation text, request_id uuid)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.display_name, p.handle, activities.names,
    case when f.user_a is not null then 'friend'
         when r.receiver_id = viewer.id then 'incoming'
         when r.sender_id = viewer.id then 'outgoing'
         else 'none' end,
    case when f.user_a is null then r.id end
  from public.profiles p
  cross join (select auth.uid() as id, lower(left(ltrim(btrim(p_query), '@'), 120)) as query) viewer
  left join public.friendships f
    on f.user_a = least(p.id, viewer.id) and f.user_b = greatest(p.id, viewer.id)
  left join lateral (
    select fr.id, fr.sender_id, fr.receiver_id
    from public.friend_requests fr
    where fr.status = 'pending' and ((fr.sender_id = p.id and fr.receiver_id = viewer.id)
      or (fr.receiver_id = p.id and fr.sender_id = viewer.id))
    order by (fr.receiver_id = viewer.id) desc, fr.id
    limit 1
  ) r on true
  left join lateral (
    select string_agg(s.name, ' · ' order by s.name) as names
    from public.profile_sports ps join public.sports s on s.id = ps.sport_id
    where ps.profile_id = p.id
  ) activities on true
  where viewer.id is not null and p.id <> viewer.id and viewer.query <> ''
    and strpos(lower(concat_ws(' ', p.display_name, ltrim(p.handle, '@'), activities.names)), viewer.query) > 0
  order by (lower(ltrim(p.handle,'@')) = viewer.query) desc nulls last, lower(p.display_name), p.id
  limit 30;
$$;
revoke all on function public.search_players(text) from public, anon;
grant execute on function public.search_players(text) to authenticated;
