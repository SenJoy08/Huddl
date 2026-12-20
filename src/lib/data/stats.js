import { supabase } from '#lib/supabase/client.js';

/**
 * @typedef {{ games: number, hosted: number, rating: number|null, ratingCount: number, attendance: number|null, sports: { name: string, games: number }[] }} HuddlStats
 */

/** @type {HuddlStats} */
export const EMPTY_STATS = {
  games: 0,
  hosted: 0,
  rating: null,
  ratingCount: 0,
  attendance: null,
  sports: []
};

/**
 * Load a public player's completed-game statistics through the hardened RPC.
 * The RPC runs the privileged aggregation server-side and exposes only the
 * public statistics shape needed by player profiles.
 * @param {string} userId
 * @returns {Promise<HuddlStats>}
 */
export async function loadPlayerStats(userId) {
  if (!userId) return { ...EMPTY_STATS, sports: [] };

  const { data, error } = await supabase.rpc('get_public_player_stats', {
    p_user_id: userId
  });

  if (error) throw error;

  /** @type {{ name?: unknown, games?: unknown }[]} */
  const publicSports = Array.isArray(data?.sports) ? data.sports : [];

  return {
    games: Number(data?.games ?? 0),
    hosted: Number(data?.hosted ?? 0),
    rating: data?.rating === null || data?.rating === undefined ? null : Number(data.rating),
    ratingCount: Number(data?.ratingCount ?? 0),
    attendance: data?.attendance === null || data?.attendance === undefined ? null : Number(data.attendance),
    sports: publicSports
      .map((sport) => ({ name: String(sport?.name ?? ''), games: Number(sport?.games ?? 0) }))
      .filter((sport) => sport.name && Number.isFinite(sport.games))
  };
}
