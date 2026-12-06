<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  /** @type {{ratings: ReturnType<typeof import('./ratings.svelte.js').createRatings>, [key: string]: any}} */
  let { ratings, openPlayerProfile, avatarColorForId } = $props();
  let state = $derived(ratings.state);
</script>

{#if state.open && state.event}
<Sheet label="Rate players" closeLabel="Close rating" disabled={state.submitting} onClose={ratings.closeRatingSheet} className="rating-sheet">
  <div class="sheet-head"><div><p class="eyebrow">POST-GAME</p><h2>Rate players</h2></div><button class="round" aria-label="Close" disabled={state.submitting} onclick={ratings.closeRatingSheet}><Icon name="close" size={20}/></button></div>
  <div class="rating-summary">
    <div class="rating-summary-copy">
      <strong>How did everyone do?</strong>
      <span>{state.event?.title}</span>
    </div>
    {#if state.players.length > 0}
      <span class="rating-progress">{state.players.filter((player) => (state.drafts[player.id]?.stars ?? 0) > 0).length}/{state.players.length} rated</span>
    {/if}
  </div>
  {#if state.players.some((player) => player.canMarkAttendance)}
    <div class="rating-host-note"><Icon name="check" size={15}/><span>As the host, you can also mark attendance.</span></div>
  {/if}
  {#if state.loadError && state.players.length === 0}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load players</strong>
      <span>{state.loadError}</span>
      <button type="button" class="tiny" disabled={state.loading} onclick={() => { if (state.event) void ratings.openRating(state.event); }}>{state.loading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if state.loading && state.players.length === 0}
    <div class="state-message load-state"><strong>Loading players…</strong><span>Getting everyone recorded for this game.</span></div>
  {:else if state.players.length === 0}
    <div class="state-message">No other players were recorded for this event.</div>
  {:else}
    <div class="rating-list">
      {#each state.players as player, index (player.id)}
        {@const playerId = player.id}
        {@const playerName = player.name}
        {@const draft = state.drafts[playerId] ?? { stars: 0, showedUp: true, skillMatch: true, note: '' }}
        <div class="rating-row" class:rating-complete={draft.stars > 0 || !draft.showedUp}>
          <div class="rating-row-head">
            <button type="button" class="rating-person profile-trigger" onclick={() => openPlayerProfile(player.id, { name: playerName })}><span class="friend-avatar {avatarColorForId(player.id)}">{playerName[0]?.toUpperCase() ?? '?'}</span><span><strong>{playerName}</strong><small>{player.role}</small></span></button>
            <span class="rating-row-status">{!draft.showedUp ? 'Didn’t show' : draft.stars > 0 ? `${draft.stars}/5` : 'Not rated'}</span>
          </div>
          <div class="rating-score">
            <div class="stars" role="radiogroup" aria-label={draft.stars > 0 ? `${draft.stars} out of 5 stars` : 'No rating selected'}>
              {#each [1, 2, 3, 4, 5] as star}
                <button
                  type="button"
                  class="star-choice"
                  class:filled={star <= draft.stars}
                  class:selected-star={draft.stars === star}
                  aria-label={`Rate ${playerName} ${star} out of 5 stars`}
                  aria-pressed={draft.stars === star}
                  disabled={!draft.showedUp || state.loading}
                  onclick={() => ratings.setPlayerRating(playerId, star)}
                >★</button>
              {/each}
            </div>
            <button
              type="button"
              class="rating-stepper"
              aria-label={`Decrease ${playerName} rating`}
              disabled={draft.stars <= 0 || !draft.showedUp || state.loading}
              onclick={() => ratings.decreasePlayerRating(playerId)}
            >−</button>
            <button
              type="button"
              class="rating-stepper"
              aria-label={`Increase ${playerName} rating`}
              disabled={!draft.showedUp || state.loading}
              onclick={() => ratings.increasePlayerRating(playerId)}
            >+</button>
          </div>
          <span class="rating-value">{draft.stars > 0 ? `${draft.stars}/5` : '—'}</span>
          {#if player.canMarkAttendance}<div class="rating-toggles"><button type="button" class:on={draft.showedUp} disabled={state.loading} onclick={() => ratings.toggleRatingField(playerId, 'showedUp')}>Showed up</button><button type="button" class:on={draft.skillMatch} disabled={!draft.showedUp || state.loading} onclick={() => ratings.toggleRatingField(playerId, 'skillMatch')}>Skill match</button></div>{/if}
        </div>
      {/each}
    </div>
    <button class="primary" disabled={state.loading} onclick={ratings.submitRatings}>{state.loading ? 'Submitting…' : 'Submit ratings'}</button>
  {/if}
</Sheet>
{/if}
