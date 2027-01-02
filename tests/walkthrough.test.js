import test from 'node:test';
import assert from 'node:assert/strict';
import { bindWalkthrough, queueFirstWalkthrough } from '../src/lib/features/walkthrough/walkthrough-state.js';
import { WALKTHROUGH_STEPS } from '../src/lib/features/walkthrough/walkthrough-steps.js';
import { placeWalkthrough } from '../src/lib/features/walkthrough/walkthrough-layout.js';

function fixture(accountId, values = new Map()) {
  let screen = 'profile';
  let previous;
  const draft = { title: 'Unsaved match' };
  const filters = { sport: 'Football' };
  const tour = bindWalkthrough({index: -1, alternate: false}, {
    accountId,
    storage: () => ({getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)}),
    onOpen: () => { previous = screen; screen = 'preview'; },
    onClose: outcome => { screen = outcome === 'completed' ? 'home' : previous; }
  });
  return { tour, values, draft, filters, get screen() { return screen; } };
}

test('only a queued account gets an optional one-time tour offer', () => {
  const first = fixture('new');
  const returning = fixture('returning');
  queueFirstWalkthrough('new');
  assert.equal(returning.tour.offerPending(),false);
  assert.equal(returning.tour.state.index,-1);
  assert.equal(first.tour.offerPending(),true);
  assert.equal(first.tour.state.index,-1);
  first.tour.dismissOffer();
  assert.equal(first.values.get('huddl:walkthrough:v1:new'),'skipped');
  assert.equal(fixture('new').tour.state.index,-1);
  const later = fixture('new');
  assert.equal(later.tour.offerPending(),false);
  assert.equal(later.tour.state.index,-1);
});

test('skip restores the original screen and application state, and replay remains available', () => {
  const user = fixture('skip');
  user.tour.replay();
  assert.equal(user.screen,'preview');
  user.tour.move(1);
  user.tour.close('skipped');
  assert.equal(user.screen,'profile');
  assert.deepEqual(user.draft,{title:'Unsaved match'});
  assert.deepEqual(user.filters,{sport:'Football'});
  assert.deepEqual([...user.values],[['huddl:walkthrough:v1:skip','skipped']]);
  queueFirstWalkthrough('skip');
  user.tour.offerPending();
  assert.equal(user.tour.state.index,-1);
  user.tour.replay();
  assert.equal(user.tour.state.index,0);
});

test('navigation honours step bounds, resets preview actions and only finishes on the last step', () => {
  const user = fixture('complete');
  user.tour.replay();
  user.tour.move(-1);
  user.tour.close('completed');
  assert.equal(user.tour.state.index,0);
  user.tour.move(2);
  user.tour.explore();
  assert.equal(user.tour.state.alternate,true);
  user.tour.move(1);
  assert.equal(user.tour.state.alternate,false);
  user.tour.move(WALKTHROUGH_STEPS.length - 4);
  user.tour.move(1);
  assert.equal(user.tour.state.index,WALKTHROUGH_STEPS.length - 1);
  user.tour.close('completed');
  assert.equal(user.screen,'home');
  assert.deepEqual([...user.values],[['huddl:walkthrough:v1:complete','completed']]);
});

test('another account can launch when localStorage already contains an outcome', () => {
  const values = fixture('recorded').values;
  fixture('recorded',values).tour.replay();
  values.set('huddl:walkthrough:v1:recorded','completed');
  const other = fixture('other',values);
  queueFirstWalkthrough('other');
  assert.equal(other.tour.offerPending(),true);
  other.tour.replay();
  assert.equal(other.tour.state.index,0);
});

test('storage failures still permit first-time launch and exit', () => {
  const state = {index:-1,alternate:false};
  const tour = bindWalkthrough(state, {
    accountId:'blocked', storage:()=>{throw new Error('blocked');}, onOpen:()=>{}, onClose:()=>{}
  });
  queueFirstWalkthrough('blocked');
  assert.equal(tour.offerPending(),true);
  tour.replay();
  assert.equal(state.index,0);
  tour.close('skipped');
  assert.equal(state.index,-1);
});

test('missing and off-screen targets fall back to a centered, usable guide', () => {
  const viewport = {width:320,height:640};
  const panel = {width:296,height:240};
  assert.deepEqual(placeWalkthrough(null,viewport,panel),{x:12,y:200,maxHeight:616,spotlight:false});
  assert.equal(placeWalkthrough({left:10,right:15,top:0,bottom:0},viewport,panel).spotlight,false);
});

test('tooltip placement uses available space without overlapping its target', () => {
  const placement = placeWalkthrough({left:12,right:300,top:420,bottom:500},
    {width:320,height:640},{width:296,height:230});
  assert.equal(placement.spotlight,true);
  assert.ok(placement.y + 230 < 420);
});
