/** @typedef {{id:string,name:string}} Entrant */
/** @typedef {{round:number,slot:number,a:string|null,b:string|null,winner:string|null,bye:boolean,score:string|null}} Match */
/** @typedef {{id:string,title:string,players:Entrant[],matches:Match[],state:'registration'|'in_progress'|'completed'|'cancelled'}} Tournament */
/** @typedef {Tournament & {entrantType:'Players'|'Teams'}} LocalTournament */

export const MIN_ENTRANTS = 2;
export const MAX_ENTRANTS = 32;

/** @param {Match[]} matches @param {Match} source @param {string} winner */
function advance(matches, source, winner) {
  const next = matches.find(match => match.round === source.round + 1 && match.slot === Math.floor(source.slot / 2));
  if (next) next[source.slot % 2 === 0 ? 'a' : 'b'] = winner;
}

/** @param {string[]} orderedEntrants @returns {Match[]} */
export function buildBracket(orderedEntrants) {
  if (new Set(orderedEntrants).size !== orderedEntrants.length ||
      orderedEntrants.length < MIN_ENTRANTS || orderedEntrants.length > MAX_ENTRANTS) {
    throw new Error('Choose between 2 and 32 distinct entrants.');
  }
  const openingSlots = 2 ** (Math.ceil(Math.log2(orderedEntrants.length)) - 1);
  /** @type {Match[]} */
  const matches = [];
  for (let slots = openingSlots, round = 0; slots >= 1; slots /= 2, round++) {
    for (let slot = 0; slot < slots; slot++) {
      const a = round === 0 ? orderedEntrants[slot] : null;
      const b = round === 0 ? orderedEntrants[slot + openingSlots] ?? null : null;
      const bye = a !== null && b === null;
      matches.push({round, slot, a, b, winner: bye ? a : null, bye, score: null});
    }
  }
  for (const match of matches) {
    if (match.bye && match.winner) advance(matches, match, match.winner);
  }
  return matches;
}

/** @param {string[]} names @param {'Players'|'Teams'} entrantType @returns {LocalTournament} */
export function createLocalTournament(names, entrantType) {
  const trimmed = names.map(name => name.trim());
  if (trimmed.some(name => !name || name.length > 60)) throw new Error('Enter a name for each entrant.');
  const players = trimmed.map((name, index) => ({id: String(index + 1), name}));
  const draw = players.map(player => player.id);
  for (let index = draw.length - 1; index > 0; index--) {
    const next = Math.floor(Math.random() * (index + 1));
    [draw[index], draw[next]] = [draw[next], draw[index]];
  }
  return {
    id: crypto.randomUUID(), title: entrantType === 'Teams' ? 'Team knockout' : 'Singles knockout',
    entrantType, state: 'in_progress', players, matches: buildBracket(draw)
  };
}

/** @param {Match[]} matches @param {number} round @param {number} slot @param {string} winner @param {string} score */
export function setBracketResult(matches, round, slot, winner, score) {
  const updated = matches.map(match => ({...match}));
  const match = updated.find(match => match.round === round && match.slot === slot);
  if (!match?.a || !match.b || (winner !== match.a && winner !== match.b)) {
    throw new Error('Choose an entrant from a ready match.');
  }
  const next = updated.find(item => item.round === round + 1 && item.slot === Math.floor(slot / 2));
  const cleanedScore = score.trim();
  if (match.winner === winner && match.score === (cleanedScore || null)) return matches;
  if (next?.winner) throw new Error('The next match already has a result.');
  if (cleanedScore.length > 80) throw new Error('Score must be 80 characters or fewer.');
  match.winner = winner;
  match.score = cleanedScore || null;
  advance(updated, match, winner);
  return updated;
}
