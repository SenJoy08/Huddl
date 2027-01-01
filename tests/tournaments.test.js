import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBracket, setBracketResult } from '../src/lib/features/tournaments/bracket.js';

test('brackets from 2 to 32 entrants place everyone once and handle byes', () => {
  for (let count = 2; count <= 32; count++) {
    const entrants = Array.from({length:count}, (_, index) => String(index));
    let matches = buildBracket(entrants);
    const first = matches.filter(match => match.round === 0);
    assert.deepEqual(first.flatMap(match => [match.a, match.b]).filter(Boolean).sort(), entrants.sort());
    for (const {round, slot} of matches) {
      const match = matches.find(item => item.round === round && item.slot === slot);
      if (!match.bye) {
        assert.ok(match.a && match.b);
        matches = setBracketResult(matches, round, slot, match.a, '');
      }
    }
    assert.equal(matches.filter(match => match.winner && !match.bye).length, count - 1);
    assert.ok(matches.at(-1).winner);
  }
});

test('correcting a result advances the corrected entrant until the next result exists', () => {
  const original = buildBracket(['a','b','c','d']);
  let matches = setBracketResult(original, 0, 0, 'a', '6–3');
  assert.equal(original.at(-1).a, null);
  assert.equal(matches.at(-1).a, 'a');
  matches = setBracketResult(matches, 0, 0, 'c', '');
  matches = setBracketResult(matches, 0, 1, 'b', '');
  assert.equal(matches.at(-1).a, 'c');
  assert.throws(() => setBracketResult(matches, 1, 0, 'a', ''), /ready match/);
  matches = setBracketResult(matches, 1, 0, 'b', '');
  assert.throws(() => setBracketResult(matches, 0, 0, 'a', ''), /next match/);
});
