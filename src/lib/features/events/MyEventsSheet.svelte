<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    profileSheet = $bindable(),
    eventsSegment,
    openEventsSheet,
    sortedEvents,
    openEvent
  } = $props();
</script>

<Sheet label="Your events" closeLabel="Close your events" onClose={() => profileSheet = null} className="events-sheet">
  <div class="sheet-head" data-tour="my-events"><div><p class="eyebrow">YOUR PLAY</p><h2>Your events</h2></div><button class="round" aria-label="Close" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <div class="events-segment" role="tablist" aria-label="Event lists">
    <button type="button" class:active={eventsSegment === 'joined'} role="tab" aria-selected={eventsSegment === 'joined'} onclick={() => openEventsSheet('joined')}>Joined</button>
    <button type="button" class:active={eventsSegment === 'hosted'} role="tab" aria-selected={eventsSegment === 'hosted'} onclick={() => openEventsSheet('hosted')}>Hosted</button>
  </div>
  {#if sortedEvents.length === 0}
    <div class="state-message">{eventsSegment === 'joined' ? 'You have not joined any games yet.' : 'You have not hosted any games yet.'}</div>
  {:else}
    <div class="events-list">
      {#each sortedEvents as event (event.id)}
        <button type="button" class="event-list-row" onclick={() => openEvent(event)}>
          <span class="event-list-accent {event.color}"></span>
          <span class="event-list-copy"><strong>{event.title}</strong><small>{event.eventType === 'esports' ? `Esports · ${event.sport}` : event.sport} · {event.date}</small><span>{event.members}/{event.capacity} players{event.visibility === 'Private' && !event.isMember ? '' : ` · ${event.location}`}</span></span>
          <span class="event-list-side"><span class="event-status-mini {event.status ?? 'upcoming'}">{event.status === 'completed' ? 'Completed' : event.status === 'cancelled' ? 'Cancelled' : event.status === 'full' ? 'Full' : 'Upcoming'}</span><Icon name="chevron" size={17}/></span>
        </button>
      {/each}
    </div>
  {/if}
</Sheet>
