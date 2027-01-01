import { supabase } from '#lib/supabase/client.js';

/** @typedef {import('#lib/features/tournaments/bracket.js').Tournament & {is_host:boolean,host_plays:boolean,starts_at:string}} HostedTournament */
/** @typedef {{event_id:string,title:string,state:HostedTournament['state'],is_host:boolean}} HostedTournamentSummary */

/** @returns {Promise<HostedTournamentSummary[]>} */
export async function loadHostedTournaments() {
  const { data, error } = await supabase.rpc('get_my_tournaments');
  if (error) throw error;
  return data ?? [];
}

/** @param {string} eventId @returns {Promise<HostedTournament|null>} */
export async function loadHostedTournament(eventId) {
  const { data, error } = await supabase.rpc('get_tournament', { p_event_id: eventId });
  if (error) throw error;
  return data;
}

/** @param {string} eventId */
export async function startHostedTournament(eventId) {
  const { error } = await supabase.rpc('start_tournament', { p_event_id: eventId });
  if (error) throw error;
}

/** @param {string} eventId @param {boolean} playing */
export async function setHostPlaying(eventId, playing) {
  const { error } = await supabase.rpc('set_tournament_host_plays', { p_event_id: eventId, p_host_plays: playing });
  if (error) throw error;
}

/** @param {string} eventId @param {import('#lib/features/tournaments/bracket.js').Match} match @param {string} winner @param {string} score */
export async function recordHostedResult(eventId, match, winner, score) {
  const { error } = await supabase.rpc('record_tournament_result', {
    p_event_id: eventId, p_round: match.round, p_slot: match.slot, p_winner: winner, p_score: score,
    p_expected_winner: match.winner, p_expected_score: match.score
  });
  if (error) throw error;
}
