import { loadEventMessages, mergeChatMessage, sendEventMessage } from '#lib/data/chat.js';
import { subscribeToEventMessages } from '#lib/data/realtime.js';

/** @typedef {import('#lib/data/events.js').HuddlEvent} HuddlEvent */
/** @typedef {import('#lib/data/chat.js').HuddlChatMessage} HuddlChatMessage */

/**
 * @param {() => {id: string, name: string} | null} getUser
 * @param {(error: unknown, fallback: string) => string} describeError
 * @param {(message: string) => void} showNotice
 */
export function createEventChat(getUser, describeError, showNotice) {
  const state = $state({
    open: false,
    event: /** @type {HuddlEvent | null} */ (null),
    draft: '',
    messages: /** @type {HuddlChatMessage[]} */ ([]),
    loading: false,
    sending: false,
    loadError: '',
    sendError: '',
    realtimeUnavailable: false
  });

  let version = 0;
  /** @type {(() => void) | undefined} */
  let stop;

  function back() {
    version++;
    stop?.();
    stop = undefined;
    state.event = null;
    state.messages = [];
    state.draft = '';
    state.loading = false;
    state.sending = false;
    state.loadError = '';
    state.sendError = '';
    state.realtimeUnavailable = false;
  }

  function open() {
    back();
    state.open = true;
  }

  function close() {
    back();
    state.open = false;
  }

  /** @param {HuddlEvent} event */
  function select(event) {
    const user = getUser();
    if (!user || event.status === 'completed' || event.status === 'cancelled') return;
    const userId = user.id;
    open();
    state.event = event;
    state.loading = true;
    const current = version;
    const isCurrent = () => current === version && getUser()?.id === userId;
    let pending = false;
    let queued = false;

    async function refresh() {
      if (!isCurrent()) return;
      if (pending) {
        queued = true;
        return;
      }
      pending = true;
      try {
        const messages = await loadEventMessages(event.id, userId);
        if (isCurrent()) {
          state.messages = messages;
          state.loadError = '';
        }
      } catch (error) {
        if (isCurrent() && state.loading) {
          state.loadError = describeError(error, 'Could not load this chat right now.');
          showNotice(state.loadError);
        }
      } finally {
        pending = false;
        if (isCurrent()) {
          state.loading = false;
          if (queued) {
            queued = false;
            void refresh();
          }
        }
      }
    }

    let connectedAt = 0;
    let lastPollAt = Date.now();
    const unsubscribe = subscribeToEventMessages(event.id, () => {
      if (document.visibilityState === 'visible') void refresh();
    }, (status) => {
      if (!isCurrent()) return;
      connectedAt = status === 'SUBSCRIBED' ? Date.now() : 0;
      state.realtimeUnavailable = !connectedAt;
      if (connectedAt) void refresh();
    });
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (connectedAt && now - connectedAt >= 10_000 && now - lastPollAt < 30_000) return;
      lastPollAt = now;
      void refresh();
    }, 2500);
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    stop = () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnReturn);
      unsubscribe();
    };
    void refresh();
  }

  function retry() {
    if (state.event && !state.loading) select(state.event);
  }

  async function send() {
    const event = state.event;
    const user = getUser();
    const text = state.draft.trim();
    if (!event || !user || !text || state.sending) return;

    const current = version;
    const isCurrent = () => current === version && getUser()?.id === user.id;
    state.draft = '';
    state.sending = true;
    state.sendError = '';
    try {
      const id = await sendEventMessage(event.id, text);
      if (isCurrent() && !state.messages.some((message) => message.id === id)) {
        state.messages = mergeChatMessage(state.messages, {
          id, eventId: event.id, senderId: user.id, sender: user.name || 'You', text,
          time: '', createdAt: new Date().toISOString(), mine: true
        });
      }
    } catch (error) {
      if (isCurrent()) {
        state.draft ||= text;
        state.sendError = describeError(error, 'Could not send the message. Please try again.');
      }
    } finally {
      if (isCurrent()) state.sending = false;
    }
  }

  return { state, open, close, back, select, retry, send };
}
