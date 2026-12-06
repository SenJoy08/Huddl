import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { SPORT_COLORS, colorForSport } from '../src/lib/data/sport-colors.js';

test('all twelve sports have separate pastel tokens and accents', async () => {
  const names = ["Football","Basketball","Badminton","Tennis","Volleyball","Cricket","Chess","Pool","Table Tennis","Futsal","Squash","Box Cricket"];
  const css = await readFile(new URL('../src/lib/components/sport-colors.css',import.meta.url),'utf8');
  const tokens = names.map(colorForSport);
  assert.equal(Object.keys(SPORT_COLORS).length,12);
  assert.equal(new Set(tokens).size,12);
  const pastels = tokens.map(token => { const m = css.match(new RegExp('\\.'+token+'\\{--sport-pastel:(#[a-f0-9]{6});--sport-accent:(#[a-f0-9]{6})\\}')); assert.ok(m,token); return m[1]; });
  assert.equal(new Set(pastels).size,12);
  assert.equal(colorForSport('Unknown sport'),'mint');
  assert.equal(colorForSport('constructor'),'mint');
});
