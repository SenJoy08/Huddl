import { WALKTHROUGH_STEPS } from './walkthrough-steps.js';

const version = 'v1';
const pending = new Set();

/** @param {string} accountId */
export function queueFirstWalkthrough(accountId) {
  pending.add(accountId);
}

/** @param {string} id */
const outcomeKey = (id) => `huddl:walkthrough:${version}:${id}`;

/** @param {() => Storage} storage @param {string} id */
function readOutcome(storage, id) {
  try {
    return storage().getItem(outcomeKey(id));
  } catch {
    return null;
  }
}

/**
 * @param {{index: number, alternate: boolean}} state
 * @param {{accountId: string, storage: () => Storage, onOpen: () => void, onClose: (outcome: 'completed'|'skipped') => void}} options
 */
export function bindWalkthrough(state, { accountId, storage, onOpen, onClose }) {
  function replay() {
    if (state.index >= 0) return;
    state.index = 0;
    state.alternate = false;
    onOpen();
  }

  function offerPending() {
    if (!pending.delete(accountId) || readOutcome(storage, accountId)) return false;
    return true;
  }

  function dismissOffer() {
    remember('skipped');
  }

  /** @param {number} offset */
  function move(offset) {
    const index = state.index + offset;
    if (state.index < 0 || index < 0 || index >= WALKTHROUGH_STEPS.length) return;
    state.index = index;
    state.alternate = false;
  }

  function explore() {
    if (WALKTHROUGH_STEPS[state.index]?.action) state.alternate = !state.alternate;
  }

  /** @param {'completed'|'skipped'} outcome */
  function close(outcome) {
    if (state.index < 0) return;
    if (outcome === 'completed' && state.index !== WALKTHROUGH_STEPS.length - 1) return;
    state.index = -1;
    state.alternate = false;
    remember(outcome);
    onClose(outcome);
  }

  /** @param {'completed'|'skipped'} outcome */
  function remember(outcome) {
    try { storage().setItem(outcomeKey(accountId), outcome); }
    catch { /* The tour remains available when storage is blocked. */ }
  }

  return { state, offerPending, dismissOffer, replay, move, explore, close };
}
