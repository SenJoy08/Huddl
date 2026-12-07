import { bindWalkthrough } from './walkthrough-state.js';

/** @param {Omit<Parameters<typeof bindWalkthrough>[1], 'storage'>} options */
export function createWalkthrough(options) {
  const state = $state({ index: -1, alternate: false });
  return bindWalkthrough(state, { ...options, storage: () => window.localStorage });
}
