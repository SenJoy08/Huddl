<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { slide } from 'svelte/transition';

  /** @type {{ chat: ReturnType<typeof import('./chat.svelte.js').createEventChat>, [key: string]: any }} */
  let { chat, chatEvents, openPlayerProfile, avatarColorForId, focusFormControl } = $props();
  let state = $derived(chat.state);
</script>

{#if state.open}
<Sheet label="Game chats" closeLabel="Close game chats" onClose={chat.close} className="chat-sheet selection-sheet">
  {#if state.event}
    <div class="chat-surface-inner" transition:slide={{ duration: 180 }}>
    <div class="sheet-head chat-detail-head"><button class="back chat-back" aria-label="Back to chats" onclick={chat.back}><Icon name="back" size={20}/></button><div><p class="eyebrow">GAME CHAT</p><h2>{state.event.title}</h2></div><button class="round" aria-label="Close" onclick={chat.close}><Icon name="close" size={20}/></button></div>
    <div class="chat-meta"><span>{state.event.members} players</span><span>Game group</span>{#if state.realtimeUnavailable}<span role="status">Live updates paused · reconnecting</span>{/if}</div>
    <div class="chat-list chat-selection-list">
      {#if state.loadError}
        <div class="state-message load-state error-state">
          <strong>Couldn’t load this chat</strong>
          <span>{state.loadError}</span>
          <button type="button" class="tiny" disabled={state.loading} onclick={chat.retry}>{state.loading ? 'Retrying…' : 'Try again'}</button>
        </div>
      {:else if state.loading}
        <div class="chat-empty">Loading messages…</div>
      {:else if (state.messages).length === 0}
        <div class="chat-empty">No messages yet. Start the conversation.</div>
      {:else}
        {#each state.messages as message (message.id)}
          <div class="chat-message chat-selection-row {message.mine ? 'mine' : ''}">
            <button type="button" class="chat-avatar-button" aria-label={`Open ${message.sender}'s profile`} onclick={() => openPlayerProfile(message.senderId, { name: message.sender })}><span class="chat-avatar {avatarColorForId(message.senderId)}">{message.sender[0]?.toUpperCase() ?? '?'}</span></button>
            <div class="chat-bubble"><button type="button" class="profile-link chat-sender-link" onclick={() => openPlayerProfile(message.senderId, { name: message.sender })}>{message.mine ? 'You' : message.sender}</button><p>{message.text}</p><small>{message.time}</small></div>
          </div>
        {/each}
      {/if}
    </div>
    {#if !state.loadError}<form class="chat-composer" onsubmit={(event) => { event.preventDefault(); chat.send(); }}>
      <input bind:value={state.draft} aria-label="Message" placeholder="Message the group…" onpointerup={focusFormControl} ontouchend={focusFormControl} />
      <button type="submit" class="chat-send" aria-label="Send message" disabled={state.sending || !state.draft.trim()}><Icon name="send" size={18}/></button>
      {#if state.sendError}<p class="editor-error chat-send-error" role="alert">{state.sendError}</p>{/if}
    </form>{/if}
    </div>
  {:else}
    <div class="chat-surface-inner" transition:slide={{ duration: 180 }}>
    <div class="sheet-head"><div><p class="eyebrow">HUDDL CHATS</p><h2>Your game chats</h2></div><button class="round" aria-label="Close" onclick={chat.close}><Icon name="close" size={20}/></button></div>
    <div class="chat-hub-list">
      {#each chatEvents as event (event.id)}
        <button class="chat-event-row" type="button" onclick={() => chat.select(event)}>
          <span class="chat-event-icon"><Icon name="message" size={20}/></span>
          <span class="chat-event-copy"><strong>{event.title}</strong><small>{event.eventType === 'esports' ? `Esports · ${event.sport}` : event.sport} · {event.date}</small></span>
          <Icon name="chevron" size={18}/>
        </button>
      {/each}
    </div>
    </div>
  {/if}
</Sheet>
{/if}
