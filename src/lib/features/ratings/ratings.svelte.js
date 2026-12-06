import { loadRatingPlayers, submitEventRatings } from '#lib/data/ratings.js';

/** @typedef {import('#lib/data/ratings.js').RatingPlayer} RatingPlayer */
/** @typedef {{id: string, hostId?: string, status?: string, isMember?: boolean, ratingsSubmitted?: boolean, title: string}} RateableEvent */
/** @typedef {{stars: number, showedUp: boolean, skillMatch: boolean, note: string}} RatingDraft */

/**
 * @param {() => {id: string} | null} getSession
 * @param {(error: unknown, fallback: string) => string} userFacingError
 * @param {(message: string) => void} showNotice
 * @param {(eventId: string) => void} onHostComplete
 * @param {() => Promise<void>} onSubmitted
 */
export function createRatings(getSession, userFacingError, showNotice, onHostComplete, onSubmitted) {
  const state = $state({
    open: false,
    event: /** @type {RateableEvent | null} */ (null),
    players: /** @type {RatingPlayer[]} */ ([]),
    drafts: /** @type {Record<string, RatingDraft>} */ ({}),
    loadError: '',
    loading: false,
    submitting: false
  });
  let ratingSessionVersion = 0;

  /** @param {string} playerId */
  function decreasePlayerRating(playerId) {
    const current = state.drafts[playerId]?.stars ?? 3;
    setPlayerRating(playerId, current - 1);
  }

  /** @param {string} playerId */
  function increasePlayerRating(playerId) {
    const current = state.drafts[playerId]?.stars ?? 3;
    setPlayerRating(playerId, current + 1);
  }

  /** @param {RateableEvent} event */
  async function openRating(event) {
    const session = getSession();
    if (!session || event.status !== 'completed' || !event.isMember || state.submitting) return false;
    const isHost = event.hostId === session.id;
    if (isHost && event.ratingsSubmitted) return false;
    const loadVersion = ++ratingSessionVersion;

    state.event = event;
    state.players = [];
    state.drafts = {};
    state.loadError = '';
    state.loading = true;
    state.open = true;

    try {
      const players = await loadRatingPlayers(event.id, session.id);
      if (loadVersion !== ratingSessionVersion || state.event?.id !== event.id) return false;

      if (!players.length) {
        if (isHost) {
          await submitEventRatings(event.id, []);
          if (loadVersion !== ratingSessionVersion) return false;
          onHostComplete(event.id);
        }
        state.open = false;
        state.event = null;
        showNotice(isHost ? 'Ratings complete' : 'There are no other players to rate');
        return false;
      }

      state.players = players;
      /** @type {Record<string, RatingDraft>} */
      const drafts = {};

      for (const player of players) {
        drafts[player.id] = {
          stars: player.stars,
          showedUp: player.canMarkAttendance ? player.showedUp : true,
          skillMatch: player.skillMatch ?? true,
          note: player.note
        };
      }

      state.drafts = drafts;
    } catch (ratingError) {
      if (loadVersion !== ratingSessionVersion || state.event?.id !== event.id) return false;
      state.loadError = userFacingError(ratingError, 'Could not load players to rate right now.');
      showNotice(state.loadError);
    } finally {
      if (loadVersion === ratingSessionVersion) state.loading = false;
    }

    return loadVersion === ratingSessionVersion && state.event?.id === event.id;
  }

  function closeRatingSheet() {
    if (state.submitting) return;
    ratingSessionVersion += 1;
    state.open = false;
    state.event = null;
    state.players = [];
    state.drafts = {};
    state.loadError = '';
    state.loading = false;
  }

  /** @param {string} playerId @param {number} stars */
  function setPlayerRating(playerId, stars) {
    const nextStars = Math.trunc(Number(stars));
    if (!Number.isFinite(nextStars) || nextStars < 1 || nextStars > 5) return;
    const current = state.drafts[playerId] ?? { stars: 0, showedUp: true, skillMatch: true, note: '' };
    state.drafts = {
      ...state.drafts,
      [playerId]: { ...current, stars: nextStars }
    };
  }


  /** @param {string} playerId @param {'showedUp' | 'skillMatch'} field */
  function toggleRatingField(playerId, field) {
    const player = state.players.find((item) => item.id === playerId);
    if (field === 'showedUp' && !player?.canMarkAttendance) return;
    const current = state.drafts[playerId] ?? { stars: 0, showedUp: true, skillMatch: true, note: '' };
    const nextValue = !current[field];
    state.drafts = {
      ...state.drafts,
      [playerId]: { ...current, [field]: nextValue, ...(field === 'showedUp' && !nextValue ? { stars: 0, skillMatch: false } : {}) }
    };
  }

  async function submitRatings() {
    if (!state.event || !getSession() || state.loading || state.submitting) return;
    const currentEvent = state.event;
    const loadVersion = ratingSessionVersion;

    const players = state.players.map((player) => ({
      player,
      draft: state.drafts[player.id] ?? { stars: 0, showedUp: true, skillMatch: true, note: '' }
    }));

    if (!players.length) {
      showNotice('There are no other players to rate');
      return;
    }

    const missingRatings = players.filter((item) => item.draft.showedUp && item.draft.stars < 1).length;
    if (missingRatings > 0) {
      showNotice(`Rate the ${missingRatings} player${missingRatings === 1 ? '' : 's'} who showed up`);
      return;
    }

    state.loading = true;
    state.submitting = true;

    try {
      const wasHostRating = await submitEventRatings(currentEvent.id, players.map(({ player, draft }) => ({
        playerId: player.id,
        stars: draft.stars,
        showedUp: player.canMarkAttendance ? draft.showedUp : true,
        skillMatch: player.canMarkAttendance && draft.showedUp ? draft.skillMatch : null,
        note: draft.note
      })));
      if (loadVersion !== ratingSessionVersion) return;
      if (wasHostRating) onHostComplete(currentEvent.id);
      state.open = false;
      state.event = null;
      state.players = [];
      state.drafts = {};
      await onSubmitted();
      showNotice(wasHostRating ? 'Ratings submitted' : 'Player ratings submitted');
    } catch (ratingError) {
      showNotice(userFacingError(ratingError, 'Could not submit ratings.'));
    } finally {
      state.loading = false;
      state.submitting = false;
    }

  }

  function destroy() {
    ratingSessionVersion++;
  }

  return { state, openRating, closeRatingSheet, setPlayerRating, decreasePlayerRating, increasePlayerRating, toggleRatingField, submitRatings, destroy };
}
