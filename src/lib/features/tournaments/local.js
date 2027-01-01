const storageKey = 'huddl:tournaments:v1';
/** @typedef {import('./bracket.js').LocalTournament} LocalTournament */

/** @returns {LocalTournament[]} */
export function loadLocalTournaments() {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (!Array.isArray(saved)) throw new Error('Saved brackets are unavailable.');
  return saved.filter(item => typeof item?.id === 'string' && Array.isArray(item.players) && Array.isArray(item.matches));
}

/** @param {LocalTournament} tournament @returns {LocalTournament[]} */
export function saveLocalTournament(tournament) {
  const saved = [tournament, ...loadLocalTournaments().filter(item => item.id !== tournament.id)];
  localStorage.setItem(storageKey, JSON.stringify(saved));
  return saved;
}
