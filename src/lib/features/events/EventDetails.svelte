<script>
  import JoinRequestPanel from './JoinRequestPanel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import EventDetailsGrid from '#lib/components/EventDetailsGrid.svelte';
  import EventPlayersPanel from '#lib/components/EventPlayersPanel.svelte';
  import { fly } from 'svelte/transition';

  let {
    closeEvent,
    selectedEvent,
    avatarColorForId,
    openPlayerProfile,
    isEventHostById,
    openSelectedEventRating,
    eventStartTimestamp,
    eventAction,
    startEdit,
    finishSelectedEvent,
    cancelSelectedEvent,
    openPendingRequestProfile,
    acceptRequest,
    rejectRequest,
    leaveSelectedEvent,
    joinSelectedEvent
  } = $props();
</script>

<main class="screen detail-screen" transition:fly|global={{ y: 18, duration: 240, opacity: 0.98 }}>
  <button class="back" aria-label="Back" onclick={closeEvent}><Icon name="back" size={23}/></button>
  <div class="detail-hero {selectedEvent.color} {selectedEvent.eventType === 'esports' ? 'esports' : ''}">
    <div class="hero-row">
      {#if selectedEvent.visibility !== 'Private' || selectedEvent.isMember}
        <div class="hero-tags"><span class="pill">{selectedEvent.sport}</span><span class="skill-tag">{selectedEvent.skill}</span></div>
      {/if}
      <span class="status-pill {selectedEvent.status ?? 'upcoming'}">{selectedEvent.status === 'full' ? 'Full' : selectedEvent.status === 'completed' ? 'Completed' : selectedEvent.status === 'cancelled' ? 'Cancelled' : selectedEvent.visibility ?? 'Public'}</span>
    </div>
    <div class="hero-copy"><h1>{selectedEvent.title}</h1>{#if selectedEvent.description}<p>{selectedEvent.description}</p>{/if}</div>
  </div>
  {#if selectedEvent.tournament && selectedEvent.isMember}
    <a class="bracket-link" href={'/tournaments?event=' + selectedEvent.id}>View tournament bracket <Icon name="chevron" size={17} /></a>
  {/if}
  <EventDetailsGrid event={selectedEvent} />
  {#if selectedEvent.visibility !== 'Private' || selectedEvent.isMember}
    <EventPlayersPanel event={selectedEvent} {avatarColorForId} onOpenPlayer={openPlayerProfile} />
  {/if}
  <div class="host-line"><span>Hosted by</span>{#if selectedEvent.visibility === 'Private' && !selectedEvent.isMember}<span>Private host</span>{:else}<button type="button" class="profile-link" onclick={() => openPlayerProfile(selectedEvent?.hostId ?? '', { name: selectedEvent?.host })}>{selectedEvent?.host ?? ''}</button>{/if}</div>

  {#if isEventHostById(selectedEvent.hostId ?? '')}
    <section class="host-actions">
      {#if selectedEvent.status === 'completed'}
        {#if !selectedEvent.tournament && !selectedEvent.ratingsSubmitted}<button class="primary" onclick={openSelectedEventRating}>Rate players</button>{/if}
      {:else if selectedEvent.status === 'upcoming' || selectedEvent.status === 'full'}
        {#if eventStartTimestamp(selectedEvent) > Date.now() && (!selectedEvent.tournament || selectedEvent.tournament.state === 'registration')}<button class="secondary" disabled={Boolean(eventAction)} onclick={() => startEdit(selectedEvent)}><Icon name="edit" size={17}/>Edit event</button>{/if}
        {#if !selectedEvent.tournament}<button class="secondary" disabled={Boolean(eventAction) || eventStartTimestamp(selectedEvent) > Date.now()} onclick={finishSelectedEvent}><Icon name="check" size={17}/>{eventAction === 'finish' ? 'Finishing…' : eventStartTimestamp(selectedEvent) > Date.now() ? 'Available at start time' : 'Finish event'}</button>{/if}
        <button class="danger" disabled={Boolean(eventAction)} onclick={cancelSelectedEvent}><Icon name="close" size={17}/>{eventAction === 'cancel' ? 'Cancelling…' : 'Cancel event'}</button>
      {/if}
      <JoinRequestPanel count={selectedEvent.pendingRequests ?? 0} {eventAction} {openPendingRequestProfile} {acceptRequest} {rejectRequest} />
    </section>
  {:else if selectedEvent.status === 'completed'}
    {#if selectedEvent.isMember && !selectedEvent.tournament}
      <section class="host-actions"><button class="primary" onclick={openSelectedEventRating}>Rate players</button></section>
    {:else}
      <div class="state-message">This event is completed.</div>
    {/if}
  {:else if selectedEvent.status === 'cancelled'}
    <div class="state-message">This event is cancelled.</div>
  {:else if selectedEvent.isMember}
    <div class="state-message">{selectedEvent.tournament ? 'You’re in this tournament.' : eventStartTimestamp(selectedEvent) <= Date.now() ? 'The start time has passed. Stay connected until the host finishes the event.' : 'You are in this game.'}</div>
    {#if eventStartTimestamp(selectedEvent) > Date.now() && (!selectedEvent.tournament || selectedEvent.tournament.state === 'registration')}<div class="join-actions"><button class="secondary" disabled={Boolean(eventAction)} onclick={leaveSelectedEvent}>{eventAction === 'leave' ? 'Leaving…' : 'Leave game'}</button></div>{/if}
  {:else if selectedEvent.tournament?.state === 'in_progress'}
    <div class="state-message">The bracket has started. Registration is closed.</div>
  {:else if selectedEvent.visibility === 'Private' && selectedEvent.hasRequested}
    <div class="state-message" role="status"><strong>Waiting for host approval</strong><span>We’ll notify you when the host responds.</span></div>
  {:else if selectedEvent.status === 'full'}
    <div class="state-message">This game is full.</div>
  {:else if eventStartTimestamp(selectedEvent) <= Date.now()}
    <div class="state-message">This event has already started.</div>
  {:else}
    <div class="join-actions" data-tour="join-game"><button class="primary" disabled={Boolean(eventAction)} onclick={joinSelectedEvent}>{eventAction === 'join' ? (selectedEvent.visibility === 'Private' ? 'Sending request…' : 'Joining…') : selectedEvent.visibility === 'Private' ? 'Request to join' : 'Join game'}</button></div>
  {/if}
</main>

<style>
  .bracket-link{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;margin:12px 0;padding:8px 11px;background:#e9e5ff;border:2px solid #171717;border-radius:14px;box-shadow:-3px 4px #d7d5da;font:800 13px Quicksand,Arial,sans-serif}
</style>
