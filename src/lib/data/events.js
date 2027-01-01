import { supabase } from '#lib/supabase/client.js';
import { colorForSport } from './sport-colors.js';

/** @param {string} requestId */
export async function loadPendingRequester(requestId) {
  const { data, error } = await supabase.from('event_join_requests')
    .select('user_id')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) throw error;
  if (!data?.user_id) throw new Error('This join request is no longer available.');
  return data.user_id;
}

/** @typedef {{ event_id: string, user_id: string, role: string }} EventMemberRow */
/** @typedef {{ id: string, event_id: string, user_id: string, status: string }} EventRequestRow */
/** @typedef {{ id: string, display_name: string|null, handle: string|null }} ProfileRow */

/** @typedef {{ event_id:string,state:'registration'|'in_progress'|'completed',host_plays:boolean }} TournamentBadge */
/** @typedef {{ id: string, eventType: 'sport' | 'esports', sport: string, gameId?: string, title: string, date: string, dateValue: string, time: string, location: string, host: string, hostId: string, members: number, capacity: number, skill: string, color: string, description: string, visibility: string, status: string, pendingRequests: number, pendingRequestId?: string|null, hasRequested: boolean, isMember: boolean, ratingsSubmitted?: boolean, platform?: string|null, gameMode?: string|null, tournament?: TournamentBadge, memberProfiles?: { id:string,name:string,handle:string,color:string }[] }} HuddlEvent */

/** @param {string} id */
function colorForId(id) {
  const colors = ['blue', 'peach', 'lavender', 'mint'];
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0;
  return colors[Math.abs(hash) % colors.length];
}

/** @param {string} value */
function dateValueFromTimestamp(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** @param {string} value */
function timeValueFromTimestamp(value) {
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** @param {string} value */
function displayDateTimeFromTimestamp(value) {
  const date = new Date(value);
  const dateText = date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
  const timeText = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
  return `${dateText}, ${timeText}`;
}

/** @param {string} dateValue @param {string} timeValue */
function startsAtIso(dateValue, timeValue) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !/^\d{2}:\d{2}$/.test(timeValue)) {
    throw new Error('Choose a valid date and time.');
  }
  const [year, month, day] = dateValue.split('-').map(Number);
  const [hours, minutes] = timeValue.split(':').map(Number);
  const date = new Date(year, month - 1, day, hours, minutes, 0, 0);
  const isExact = date.getFullYear() === year && date.getMonth() === month - 1
    && date.getDate() === day && date.getHours() === hours && date.getMinutes() === minutes;
  if (!isExact || date.getTime() <= Date.now()) throw new Error('Choose a date and time in the future.');
  return date.toISOString();
}

/**
 * Convert raw event rows plus their related records into the shape used by Huddl.
 * @param {Array<Record<string, any>>} eventRows
 * @param {string} userId
 * @returns {Promise<HuddlEvent[]>}
 */
async function hydrateEvents(eventRows, userId) {
  if (!eventRows?.length) return [];

  const eventIds = eventRows.map((row) => row.id);
  const hostIds = [...new Set(eventRows.map((row) => row.host_id).filter(Boolean))];

  const [sportResult, esportsResult, memberResult, requestResult, hostResult, tournamentResult] = await Promise.all([
    supabase.from('event_sports').select('event_id, sport_id, skill_level_code').in('event_id', eventIds),
    supabase.rpc('get_event_esports_previews', { p_event_ids: eventIds }),
    supabase.from('event_members').select('event_id, user_id, role').in('event_id', eventIds),
    supabase.from('event_join_requests').select('id, event_id, user_id, status').eq('status', 'pending').in('event_id', eventIds),
    supabase.from('profiles').select('id, display_name, handle').in('id', hostIds),
    supabase.rpc('get_tournament_badges', { p_event_ids: eventIds })
  ]);
  const tournaments = new Map(/** @type {TournamentBadge[]} */ (tournamentResult.data ?? []).map(row => [row.event_id, row]));

  const firstError = sportResult.error ?? esportsResult.error ?? memberResult.error ?? requestResult.error ?? hostResult.error;
  if (firstError) {
    console.error('Event hydration details failed; keeping base events visible:', firstError);
    return eventRows.map((row) => ({
      id: row.id,
      eventType: row.event_type_code === 'esports' ? 'esports' : 'sport',
      sport: row.event_type_code === 'private' ? 'Private game' : row.event_type_code === 'esports' ? 'Esports' : 'Sport',
      title: row.title,
      date: displayDateTimeFromTimestamp(row.starts_at),
      dateValue: dateValueFromTimestamp(row.starts_at),
      time: timeValueFromTimestamp(row.starts_at),
      location: row.location_name ?? 'Location shared after joining',
      host: 'Player',
      hostId: row.host_id,
      members: Math.max(0, (row.member_count ?? 0) - (tournaments.get(row.id)?.host_plays === false ? 1 : 0)),
      capacity: (row.capacity ?? 0) - (tournaments.get(row.id)?.host_plays === false ? 1 : 0),
      tournament: tournaments.get(row.id),
      skill: 'Intermediate',
      color: row.event_type_code === 'esports' ? 'esports' : 'mint',
      description: row.description ?? 'A new Huddl event.',
      visibility: row.visibility === 'private' ? 'Private' : 'Public',
      status: row.status,
      pendingRequests: 0,
      pendingRequestId: null,
      hasRequested: false,
      isMember: row.host_id === userId,
      ratingsSubmitted: Boolean(row.host_rated_at),
      platform: null,
      gameMode: null,
      memberProfiles: []
    }));
  }

  const sportRows = sportResult.data ?? [];
  /** @type {{event_id: string, game_id: string, skill_level_code: string, platform: string | null, game_mode: string | null}[]} */
  const esportsRows = esportsResult.data ?? [];
  const memberRows = memberResult.data ?? [];
  const requestRows = requestResult.data ?? [];

  const sportIds = [...new Set(sportRows.map((row) => row.sport_id))];
  const skillCodes = [...new Set([...sportRows.map((row) => row.skill_level_code), ...esportsRows.map((row) => row.skill_level_code)].filter(Boolean))];
  const gameIds = [...new Set(esportsRows.map((row) => row.game_id))];
  const memberIds = [...new Set(memberRows.map((row) => row.user_id))];

  const [sportsResult, skillsResult, gamesResult, memberProfilesResult] = await Promise.all([
    sportIds.length ? supabase.from('sports').select('id, name').in('id', sportIds) : Promise.resolve({ data: [], error: null }),
    skillCodes.length ? supabase.from('skill_levels').select('code, name').in('code', skillCodes) : Promise.resolve({ data: [], error: null }),
    gameIds.length ? supabase.from('esports_games').select('id, name, platform').in('id', gameIds) : Promise.resolve({ data: [], error: null }),
    memberIds.length ? supabase.from('profiles').select('id, display_name, handle').in('id', memberIds) : Promise.resolve({ data: [], error: null })
  ]);
  const lookupError = sportsResult.error ?? skillsResult.error ?? gamesResult.error ?? memberProfilesResult.error;
  if (lookupError) {
    console.error('Event catalog hydration failed; keeping base events visible:', lookupError);
  }

  const sportByEvent = new Map(sportRows.map((row) => [row.event_id, row]));
  const esportsByEvent = new Map(esportsRows.map((row) => [row.event_id, row]));
  const sportNameById = new Map((sportsResult.data ?? []).map((row) => [row.id, row.name]));
  const skillNameByCode = new Map((skillsResult.data ?? []).map((row) => [row.code, row.name]));
  const gameById = new Map((gamesResult.data ?? []).map((row) => [row.id, row]));
  const hostNameById = new Map((hostResult.data ?? []).map((row) => [row.id, row.display_name]));
  const profileById = new Map((memberProfilesResult.data ?? []).map((row) => [row.id, row]));

  /** @type {Map<string, EventMemberRow[]>} */
  const membersByEvent = new Map();
  for (const row of memberRows) {
    const current = membersByEvent.get(row.event_id) ?? [];
    current.push(row);
    membersByEvent.set(row.event_id, current);
  }

  /** @type {Map<string, EventRequestRow[]>} */
  const requestsByEvent = new Map();
  for (const row of requestRows) {
    const current = requestsByEvent.get(row.event_id) ?? [];
    current.push(row);
    requestsByEvent.set(row.event_id, current);
  }

  return eventRows.flatMap((row) => {
    const isEsports = row.event_type_code === 'esports';
    const sportRow = sportByEvent.get(row.id);
    const esportsRow = esportsByEvent.get(row.id);
    const game = esportsRow ? gameById.get(esportsRow.game_id) : undefined;
    const label = row.event_type_code === 'private' ? 'Private game' : isEsports
      ? game?.name ?? 'Esports'
      : sportRow
        ? sportNameById.get(sportRow.sport_id) ?? 'Sport'
        : 'Sport';

    const members = membersByEvent.get(row.id) ?? [];
    const tournament = tournaments.get(row.id);
    const organizerSlots = tournament?.host_plays === false ? 1 : 0;
    const pendingRequests = requestsByEvent.get(row.id) ?? [];
    const host = hostNameById.get(row.host_id) ?? 'Player';
    const memberProfiles = members.filter(member => !organizerSlots || member.role !== 'host').map(/** @param {EventMemberRow} member */ (member) => {
      const profile = profileById.get(member.user_id);
      return {
        id: member.user_id,
        name: profile?.display_name ?? 'Player',
        handle: profile?.handle ?? '',
        color: colorForId(member.user_id)
      };
    });

    return [{
      id: row.id,
      eventType: isEsports ? 'esports' : 'sport',
      sport: label,
      gameId: game?.id,
      title: row.title,
      date: displayDateTimeFromTimestamp(row.starts_at),
      dateValue: dateValueFromTimestamp(row.starts_at),
      time: timeValueFromTimestamp(row.starts_at),
      location: row.location_name ?? 'Location shared after joining',
      host,
      hostId: row.host_id,
      members: Math.max(0, (row.member_count ?? members.length) - organizerSlots),
      capacity: (row.capacity ?? 0) - organizerSlots,
      tournament,
      skill: skillNameByCode.get((isEsports ? esportsRow?.skill_level_code : sportRow?.skill_level_code) ?? '') ?? 'Intermediate',
      color: isEsports ? 'esports' : colorForSport(label),
      description: row.description ?? 'A new Huddl event.',
      visibility: row.visibility === 'private' ? 'Private' : 'Public',
      status: row.status,
      hasRequested: pendingRequests.some(/** @param {EventRequestRow} request */ (request) => request.user_id === userId),
      pendingRequests: pendingRequests.filter(/** @param {EventRequestRow} request */ (request) => request.user_id !== userId).length,
      pendingRequestId: pendingRequests.find(/** @param {EventRequestRow} request */ (request) => request.user_id !== userId)?.id ?? null,
      isMember: row.host_id === userId || members.some(/** @param {EventMemberRow} member */ (member) => member.user_id === userId),
      ratingsSubmitted: Boolean(row.host_rated_at),
      platform: isEsports ? (esportsRow?.platform ?? game?.platform ?? null) : null,
      gameMode: isEsports ? esportsRow?.game_mode ?? null : null,
      memberProfiles
    }];
  });
}

/** @typedef {{p_search?: string, p_sport?: string, p_game?: string, p_esports?: boolean, p_skill?: string, p_from?: string, p_to?: string, p_full?: boolean}} DiscoveryOptions */
/** @typedef {{p_after_starts_at: string, p_after_id: string}} DiscoveryCursor */

/** @param {string} userId @param {DiscoveryOptions} options @param {DiscoveryCursor | null} cursor */
export async function loadSportEvents(userId, options = {}, cursor = null) {
  const { data, error } = await supabase.rpc('get_discoverable_events_page', { ...options, ...cursor });
  if (error) throw error;
  const rows = data ?? [];
  const last = rows.at(-1);
  return {
    events: await hydrateEvents(rows, userId),
    cursor: rows.length === 30 && last ? {p_after_starts_at: last.starts_at, p_after_id: last.id} : null
  };
}

/**
 * Load every event the current user has hosted or joined, including completed and cancelled games.
 * This deliberately uses the user's own host/member IDs rather than the Home feed query,
 * so historical and private games are not dropped just because they are no longer discoverable.
 * @param {string} userId
 * @returns {Promise<HuddlEvent[]>}
 */
export async function loadUserEvents(userId) {
  const { data: eventRows, error: eventError } = await supabase.rpc('get_my_events');

  if (eventError) throw eventError;
  return hydrateEvents(eventRows ?? [], userId);
}

/** @param {{title:string,description:string,dateValue:string,time:string,location:string,capacity:number|string,visibility:string,sport:string,skill:string,tournament?:boolean,hostPlays?:boolean}} form */
export async function createSportEvent(form) {
  const [{ data: sportRow, error: sportError }, { data: skillRow, error: skillError }] = await Promise.all([
    supabase.from('sports').select('id').eq('name', form.sport).maybeSingle(),
    supabase.from('skill_levels').select('code').eq('name', form.skill).maybeSingle()
  ]);

  if (sportError) throw sportError;
  if (skillError) throw skillError;
  if (!sportRow?.id) throw new Error('Selected sport is unavailable.');
  if (!skillRow?.code) throw new Error('Selected skill level is unavailable.');

  const startsAt = startsAtIso(form.dateValue, form.time);
  const args = {
    p_title: form.title.trim(),
    p_description: form.description?.trim() || null,
    p_starts_at: startsAt,
    p_location_name: form.location.trim(),
    p_capacity: Number(form.capacity),
    p_visibility: form.visibility === 'Private' ? 'private' : 'public',
    p_sport_id: sportRow.id,
    p_skill_level_code: skillRow.code
  };
  const { data: eventId, error } = form.tournament
    ? await supabase.rpc('create_singles_tournament', { ...args, p_host_plays: form.hostPlays !== false })
    : await supabase.rpc('create_sport_event', args);

  if (error) throw error;
  return eventId;
}


/** @param {{title:string,description:string,dateValue:string,time:string,location:string,capacity:number|string,visibility:string,gameId:string,platform:string,gameMode:string,skill:string}} form */
export async function createEsportsEvent(form) {
  const [{ data: gameRow, error: gameError }, { data: skillRow, error: skillError }] = await Promise.all([
    supabase
      .from('esports_games')
      .select('id, platform')
      .eq('id', form.gameId)
      .eq('enabled', true)
      .maybeSingle(),
    supabase
      .from('skill_levels')
      .select('code')
      .eq('name', form.skill)
      .maybeSingle()
  ]);

  if (gameError) throw gameError;
  if (skillError) throw skillError;
  if (!gameRow?.id) throw new Error('Selected esports game is unavailable.');
  if (!skillRow?.code) throw new Error('Selected skill level is unavailable.');

  const startsAt = startsAtIso(form.dateValue, form.time);
  const { data: eventId, error } = await supabase.rpc('create_esports_event', {
    p_title: form.title.trim(),
    p_description: form.description?.trim() || null,
    p_starts_at: startsAt,
    p_location_name: form.location.trim(),
    p_capacity: Number(form.capacity),
    p_visibility: form.visibility === 'Private' ? 'private' : 'public',
    p_game_id: gameRow.id,
    p_platform: form.platform?.trim() || gameRow.platform || null,
    p_game_mode: form.gameMode?.trim() || null,
    p_skill_level_code: skillRow.code,
    p_team_size: null
  });

  if (error) throw error;
  return eventId;
}

/** @param {string} eventId */
export async function joinPublicEvent(eventId) {
  const { data, error } = await supabase.rpc('join_event', { p_event_id: eventId });
  if (error) throw error;
  return data;
}

/** @param {string} eventId */
export async function requestPrivateEvent(eventId) {
  const { data, error } = await supabase.rpc('request_event_join', {
    p_event_id: eventId
  });
  if (error) throw error;
  return data;
}

/** @param {string} eventId */
export async function leaveEvent(eventId) {
  const { data, error } = await supabase.rpc('leave_event', { p_event_id: eventId });
  if (error) throw error;
  return data;
}

/** @param {string} eventId @param {{title:string,description:string,dateValue:string,time:string,location:string,capacity:number|string,visibility:string,sport:string,skill:string}} form */
export async function updateSportEvent(eventId, form) {
  const [{ data: sportRow, error: sportError }, { data: skillRow, error: skillError }] = await Promise.all([
    supabase.from('sports').select('id').eq('name', form.sport).maybeSingle(),
    supabase.from('skill_levels').select('code').eq('name', form.skill).maybeSingle()
  ]);

  if (sportError) throw sportError;
  if (skillError) throw skillError;
  if (!sportRow?.id) throw new Error('Selected sport is unavailable.');
  if (!skillRow?.code) throw new Error('Selected skill level is unavailable.');

  const startsAt = startsAtIso(form.dateValue, form.time);
  const { error } = await supabase.rpc('update_sport_event', {
    p_event_id: eventId,
    p_title: form.title.trim(),
    p_description: form.description?.trim() || null,
    p_starts_at: startsAt,
    p_location_name: form.location.trim(),
    p_capacity: Number(form.capacity),
    p_visibility: form.visibility === 'Private' ? 'private' : 'public',
    p_sport_id: sportRow.id,
    p_skill_level_code: skillRow.code
  });
  if (error) throw error;
}


/** @param {string} eventId @param {{title:string,description:string,dateValue:string,time:string,location:string,capacity:number|string,visibility:string,gameId:string,platform:string,gameMode:string,skill:string}} form */
export async function updateEsportsEvent(eventId, form) {
  const [{ data: gameRow, error: gameError }, { data: skillRow, error: skillError }] = await Promise.all([
    supabase
      .from('esports_games')
      .select('id, platform')
      .eq('id', form.gameId)
      .eq('enabled', true)
      .maybeSingle(),
    supabase
      .from('skill_levels')
      .select('code')
      .eq('name', form.skill)
      .maybeSingle()
  ]);
  if (gameError) throw gameError;
  if (skillError) throw skillError;
  if (!gameRow?.id) throw new Error('Selected esports game is unavailable.');
  if (!skillRow?.code) throw new Error('Selected skill level is unavailable.');

  const startsAt = startsAtIso(form.dateValue, form.time);
  const { error } = await supabase.rpc('update_esports_event', {
    p_event_id: eventId,
    p_title: form.title.trim(),
    p_description: form.description?.trim() || null,
    p_starts_at: startsAt,
    p_location_name: form.location.trim(),
    p_capacity: Number(form.capacity),
    p_visibility: form.visibility === 'Private' ? 'private' : 'public',
    p_game_id: gameRow.id,
    p_platform: form.platform?.trim() || gameRow.platform || null,
    p_game_mode: form.gameMode?.trim() || null,
    p_skill_level_code: skillRow.code
  });
  if (error) throw error;
}

/** @param {string} eventId @param {'completed'|'cancelled'} status */
export async function setEventStatus(eventId, status) {
  if (status === 'completed') {
    const { data, error } = await supabase.rpc('complete_event', {
      p_event_id: eventId
    });
    if (error) throw error;
    return data;
  }

  if (status !== 'cancelled') throw new Error('Unsupported event status change.');
  const { data, error } = await supabase.rpc('cancel_event', {
    p_event_id: eventId
  });
  if (error) throw error;
  return data;
}

/** @param {string} requestId @param {boolean} accept */
export async function decideEventJoinRequest(requestId, accept) {
  const { data, error } = await supabase.rpc('decide_event_join_request', {
    p_request_id: requestId,
    p_accept: accept
  });
  if (error) throw error;
  return data;
}
