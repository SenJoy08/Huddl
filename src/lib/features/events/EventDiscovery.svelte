<script>
  import { eventStartTimestamp, toDateValue } from './local-date.js';
  import { colorForSport } from '#lib/data/sport-colors.js';
  import Icon from '#lib/components/Icon.svelte';
  import EventCard from '#lib/components/EventCard.svelte';
  import { fade, fly, slide } from 'svelte/transition';

  /** @type {{ eventList: MockEvent[], esportsGames: import('#lib/data/esports.js').EsportsGame[], [key: string]: any }} */
  let {
    discoveryFilters,
    openNotifications,
    unreadNotifications,
    avatarColorForId,
    session,
    userProfile,
    navigate,
    sports,
    esportsGames,
    focusFormControl,
    skillLevels,
    eventsLoadError,
    eventsLoading,
    refreshEvents,
    eventList,
    openEvent,
    openPlayerProfile,
    applyDiscoveryFilters = undefined,
    loadMoreEvents = undefined,
    hasMoreEvents = false,
    loadingMoreEvents = false
  } = $props();

  /** @typedef {{ id: string, sport: string, title: string, startsAt?: string, date: string, dateValue?: string, time?: string, location: string, host: string, hostId?: string, members: number, capacity: number, skill: string, color: string, description: string, visibility?: string, status?: string, pendingRequests?: number, pendingRequestId?: string | null, hasRequested?: boolean, isMember?: boolean, ratingsSubmitted?: boolean, eventType?: 'sport' | 'esports', platform?: string | null, gameMode?: string | null, gameId?: string, memberProfiles?: { id:string, name:string, handle:string, color:string }[] }} MockEvent */
  let homeFilterIsEsports = $derived(discoveryFilters.filter === 'Esports' || discoveryFilters.filter.startsWith('esport:'));
  let eventSearchQuery = $derived(discoveryFilters.eventSearch.trim().toLowerCase());
  let filteredEvents = $derived(applyDiscoveryFilters ? eventList : (
    discoveryFilters.filter === 'All'
      ? eventList
      : discoveryFilters.filter === 'Esports'
        ? eventList.filter((event) => event.eventType === 'esports')
        : discoveryFilters.filter.startsWith('esport:')
          ? eventList.filter((event) => event.eventType === 'esports' && event.gameId === discoveryFilters.filter.slice(7))
          : eventList.filter((event) => event.eventType !== 'esports' && event.sport === discoveryFilters.filter)
  )
    .filter((event) => (event.status === 'upcoming' || event.status === 'full') && eventStartTimestamp(event) > Date.now())
    .filter((event) => {
      if (discoveryFilters.eventAvailabilityFilter === 'open') return event.status !== 'full';
      if (discoveryFilters.eventAvailabilityFilter === 'full') return event.status === 'full';
      return true;
    })
    .filter((event) => {
      if (discoveryFilters.eventSkillFilter === 'all') return true;
      return event.skill === discoveryFilters.eventSkillFilter;
    })
    .filter((event) => {
      if (discoveryFilters.eventTimeFilter === 'all') return true;
      if (!event.dateValue) return false;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const eventDate = new Date(`${event.dateValue}T12:00:00`);
      if (discoveryFilters.eventTimeFilter === 'today') return event.dateValue === toDateValue(today);
      if (discoveryFilters.eventTimeFilter === 'week') {
        const weekEnd = new Date(today);
        weekEnd.setDate(today.getDate() + 7);
        return eventDate >= today && eventDate < weekEnd;
      }
      if (discoveryFilters.eventTimeFilter === 'later') {
        const weekEnd = new Date(today);
        weekEnd.setDate(today.getDate() + 7);
        return eventDate >= weekEnd;
      }
      return true;
    })
    .filter((event) => eventSearchMatches(event, eventSearchQuery)));
  let activeEventFilterCount = $derived([
    discoveryFilters.eventTimeFilter !== 'all',
    discoveryFilters.eventAvailabilityFilter !== 'all',
    discoveryFilters.eventSkillFilter !== 'all'
  ].filter(Boolean).length);
  let discoveryEvents = $derived([...filteredEvents].sort((a, b) => compareDiscoveryEvents(a, b, discoveryFilters.eventSortMode, userProfile)));
  /** @param {MockEvent} event @param {string} query */
  function eventSearchMatches(event, query) {
    if (!query) return true;
    const gameName = event.gameId
      ? esportsGames.find((game) => game.id === event.gameId)?.name ?? ''
      : '';
    const haystack = [
      event.title,
      event.description,
      event.location,
      event.host,
      event.sport,
      gameName
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  }

  /** @param {MockEvent} event @param {{sports?: string[], skills?: string[]}} userProfile */
  function eventRecommendationScore(event, userProfile) {
    const eventSport = String(event.sport ?? '').trim().toLowerCase();
    const profileSports = Array.isArray(userProfile?.sports) ? userProfile.sports : [];
    const matchingSportIndex = profileSports.findIndex((sport) => String(sport).trim().toLowerCase() === eventSport);
    let score = 0;

    if (matchingSportIndex >= 0) {
      score += 100;
      const matchingSkill = userProfile?.skills?.[matchingSportIndex];
      if (matchingSkill && String(matchingSkill).toLowerCase() === String(event.skill ?? '').toLowerCase()) score += 35;
    }

    if (event.status !== 'full') score += 15;

    const start = eventStartTimestamp(event);
    if (start !== Number.MAX_SAFE_INTEGER) {
      const hoursAway = Math.max(0, (start - Date.now()) / 3600000);
      score += Math.max(0, 12 - hoursAway / 24);
    }

    return score;
  }

  /** @param {MockEvent} a @param {MockEvent} b @param {string} sortMode @param {{sports?: string[], skills?: string[]}} userProfile */
  function compareDiscoveryEvents(a, b, sortMode, userProfile) {
    if (sortMode === 'soonest') {
      const timeDiff = eventStartTimestamp(a) - eventStartTimestamp(b);
      if (timeDiff !== 0) return timeDiff;
      return a.capacity && b.capacity ? (a.capacity - a.members) - (b.capacity - b.members) : 0;
    }

    const scoreDiff = eventRecommendationScore(b, userProfile) - eventRecommendationScore(a, userProfile);
    if (scoreDiff !== 0) return scoreDiff;
    return eventStartTimestamp(a) - eventStartTimestamp(b);
  }

  $effect(() => {
    if (!applyDiscoveryFilters) return;
    const {filter, eventSearch, eventTimeFilter, eventAvailabilityFilter, eventSkillFilter} = discoveryFilters;
    /** @type {import('#lib/data/events.js').DiscoveryOptions} */
    const options = {};
    const search = eventSearch.trim();
    if (search) options.p_search = search;
    if (filter === 'Esports') options.p_esports = true;
    else if (filter.startsWith('esport:')) options.p_game = filter.slice(7);
    else if (filter !== 'All') options.p_sport = filter;
    if (eventSkillFilter !== 'all') options.p_skill = eventSkillFilter;
    if (eventAvailabilityFilter !== 'all') options.p_full = eventAvailabilityFilter === 'full';
    if (eventTimeFilter !== 'all') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const end = new Date(today);
      end.setDate(today.getDate() + (eventTimeFilter === 'today' ? 1 : 7));
      if (eventTimeFilter === 'later') options.p_from = end.toISOString();
      else {
        options.p_from = today.toISOString();
        options.p_to = end.toISOString();
      }
    }
    const timer = setTimeout(() => applyDiscoveryFilters(options), 220);
    return () => clearTimeout(timer);
  });

  function clearEventFilters() {
    discoveryFilters.eventTimeFilter = 'all';
    discoveryFilters.eventAvailabilityFilter = 'all';
    discoveryFilters.eventSkillFilter = 'all';
  }

  /** @param {string} nextFilter */
  function chooseHomeFilter(nextFilter) {
    discoveryFilters.filter = nextFilter;
    discoveryFilters.homeSportsOpen = false;
    discoveryFilters.homeEsportsOpen = false;
  }

  function toggleHomeSports() {
    discoveryFilters.homeSportsOpen = !discoveryFilters.homeSportsOpen;
    discoveryFilters.homeEsportsOpen = false;
  }

  function toggleHomeEsports() {
    discoveryFilters.homeEsportsOpen = !discoveryFilters.homeEsportsOpen;
    discoveryFilters.homeSportsOpen = false;
  }

</script>

<main class="screen" transition:fade|global={{ duration: 170 }}>
  <header class="toolbar"><div><p class="eyebrow">HUDDL</p><h1>Find your next game.</h1></div><div class="toolbar-actions"><button class="notification-button" aria-label="Notifications" onclick={openNotifications}><Icon name="bell" size={21}/>{#if unreadNotifications > 0}<span class="notification-dot">{unreadNotifications}</span>{/if}</button><button class="avatar {avatarColorForId(session?.id ?? userProfile.name)}" aria-label="Profile" onclick={() => navigate('profile')}>{session?.name?.[0]?.toUpperCase() ?? 'S'}</button></div></header>
  <div class="filters home-filters" data-tour="categories">
    <button class:chosen={discoveryFilters.filter === 'All'} onclick={() => chooseHomeFilter('All')}>All</button>
    <button class="esports-filter-button" aria-expanded={discoveryFilters.homeEsportsOpen} class:chosen={homeFilterIsEsports} onclick={toggleHomeEsports}>Esports <span aria-hidden="true">⌄</span></button>
    <button class="sports-filter-button" aria-expanded={discoveryFilters.homeSportsOpen} class:chosen={discoveryFilters.filter !== 'All' && !homeFilterIsEsports} onclick={toggleHomeSports}>Sports <span aria-hidden="true">⌄</span></button>
  </div>
  {#if discoveryFilters.homeSportsOpen}
    <div class="home-filter-popover home-sports-popover" transition:slide={{ duration: 170 }}>
      {#each sports.slice(1) as sport (sport)}
        <button class="home-filter-option sports-option {colorForSport(sport)}" class:selected-choice={discoveryFilters.filter === sport} onclick={() => chooseHomeFilter(sport)}>{sport}<span class="choice-check">{discoveryFilters.filter === sport ? '✓' : ''}</span></button>
      {/each}
    </div>
  {:else if discoveryFilters.homeEsportsOpen}
    <div class="home-filter-popover home-esports-popover" transition:slide={{ duration: 170 }}>
      <button class="home-filter-option esports-option" class:selected-choice={discoveryFilters.filter === 'Esports'} onclick={() => chooseHomeFilter('Esports')}>All Esports<span class="choice-check">{discoveryFilters.filter === 'Esports' ? '✓' : ''}</span></button>
      {#if esportsGames.length === 0}
        <div class="home-filter-empty">No esports games available.</div>
      {:else}
        {#each esportsGames as game (game.id)}
          <button class="home-filter-option esports-option" class:selected-choice={discoveryFilters.filter === `esport:${game.id}`} onclick={() => chooseHomeFilter(`esport:${game.id}`)}>{game.name}<span class="choice-check">{discoveryFilters.filter === `esport:${game.id}` ? '✓' : ''}</span></button>
        {/each}
      {/if}
    </div>
  {/if}
  <div class="event-discovery-tools">
    <div class="event-search">
      <Icon name="search" size={19}/>
      <input bind:value={discoveryFilters.eventSearch} aria-label="Search games" placeholder="Search games" onpointerup={focusFormControl} ontouchend={focusFormControl} />
      {#if discoveryFilters.eventSearch}
        <button type="button" class="event-search-clear" aria-label="Clear game search" onclick={() => discoveryFilters.eventSearch = ''}><Icon name="close" size={16}/></button>
      {/if}
    </div>
    <button type="button" class="event-filter-button" class:active={discoveryFilters.eventFilterOpen || activeEventFilterCount > 0} aria-expanded={discoveryFilters.eventFilterOpen} aria-label="Filter games" onclick={() => discoveryFilters.eventFilterOpen = !discoveryFilters.eventFilterOpen}>
      <Icon name="discoveryFilters.filter" size={18}/><span>Filter</span>{#if activeEventFilterCount > 0}<b>{activeEventFilterCount}</b>{/if}
    </button>
  </div>
  {#if discoveryFilters.eventFilterOpen}
    <div class="event-filter-popover" data-tour="advanced-filters" transition:slide={{ duration: 170 }}>
      <div class="event-filter-head"><div><strong>Refine games</strong><small>Choose only what you want to see.</small></div>{#if activeEventFilterCount > 0}<button type="button" class="tiny" onclick={clearEventFilters}>Clear</button>{/if}</div>
      <div class="event-filter-section"><span>When</span><div class="event-filter-chips">
        <button type="button" class:chosen={discoveryFilters.eventTimeFilter === 'all'} onclick={() => discoveryFilters.eventTimeFilter = 'all'}>Any time</button>
        <button type="button" class:chosen={discoveryFilters.eventTimeFilter === 'today'} onclick={() => discoveryFilters.eventTimeFilter = 'today'}>Today</button>
        <button type="button" class:chosen={discoveryFilters.eventTimeFilter === 'week'} onclick={() => discoveryFilters.eventTimeFilter = 'week'}>Next 7 days</button>
        <button type="button" class:chosen={discoveryFilters.eventTimeFilter === 'later'} onclick={() => discoveryFilters.eventTimeFilter = 'later'}>Later</button>
      </div></div>
      <div class="event-filter-section"><span>Availability</span><div class="event-filter-chips">
        <button type="button" class:chosen={discoveryFilters.eventAvailabilityFilter === 'open'} onclick={() => discoveryFilters.eventAvailabilityFilter = 'open'}>Open spots</button>
        <button type="button" class:chosen={discoveryFilters.eventAvailabilityFilter === 'all'} onclick={() => discoveryFilters.eventAvailabilityFilter = 'all'}>Any</button>
        <button type="button" class:chosen={discoveryFilters.eventAvailabilityFilter === 'full'} onclick={() => discoveryFilters.eventAvailabilityFilter = 'full'}>Full</button>
      </div></div>
      <div class="event-filter-section"><span>Skill</span><div class="event-filter-chips">
        <button type="button" class:chosen={discoveryFilters.eventSkillFilter === 'all'} onclick={() => discoveryFilters.eventSkillFilter = 'all'}>Any skill</button>
        {#each skillLevels as level (level)}<button type="button" class:chosen={discoveryFilters.eventSkillFilter === level} onclick={() => discoveryFilters.eventSkillFilter = level}>{level}</button>{/each}
      </div></div>
    </div>
  {/if}
  {#if eventsLoadError && discoveryEvents.length === 0}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load games</strong>
      <span>Check your connection and try again.</span>
      <button type="button" class="tiny" disabled={eventsLoading} onclick={() => refreshEvents()}>{eventsLoading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if eventsLoading && eventList.length === 0}
    <div class="discovery-skeleton-list" aria-label="Loading games">
      {#each [1, 2, 3] as item (item)}
        <div class="event-skeleton">
          <span class="skeleton-line wide"></span>
          <span class="skeleton-line medium"></span>
          <span class="skeleton-line short"></span>
          <div class="skeleton-footer"><span class="skeleton-pill"></span><span class="skeleton-pill small"></span></div>
        </div>
      {/each}
    </div>
  {/if}
  <a class="tournaments-link" href="/tournaments" data-tour="tournaments">
    <Icon name="bolt" size={17} /> Tournaments <Icon name="chevron" size={16} />
  </a>
  <section>
    <div class="section-head discovery-head" data-tour="discovery">
      <div><h2>{eventSearchQuery ? 'Search results' : 'Upcoming'}</h2><span>{discoveryEvents.length} {discoveryEvents.length === 1 ? 'game' : 'games'}</span></div>
      <div class="discovery-sort" role="group" aria-label="Sort games">
        <button type="button" class:chosen={discoveryFilters.eventSortMode === 'recommended'} onclick={() => discoveryFilters.eventSortMode = 'recommended'}>For you</button>
        <button type="button" class:chosen={discoveryFilters.eventSortMode === 'soonest'} onclick={() => discoveryFilters.eventSortMode = 'soonest'}>Soonest</button>
      </div>
    </div>
    {#if discoveryEvents.length === 0}
      <div class="state-message home-empty-state">
        <strong>{eventSearchQuery ? 'No games found' : homeFilterIsEsports ? 'No esports games right now' : discoveryFilters.filter !== 'All' ? `No ${discoveryFilters.filter} games right now` : 'No games right now'}</strong>
        <span>{eventSearchQuery ? 'Try a different game, sport, host or location.' : 'Check back soon or create a game for others to join.'}</span>
        {#if eventSearchQuery}<button type="button" class="tiny" onclick={() => discoveryFilters.eventSearch = ''}>Clear search</button>{/if}
      </div>
    {:else}
      <div class="feed">
        {#each discoveryEvents as event (event.id)}
          <div class="event-discovery-item" transition:fly={{ y: 10, duration: 180, opacity: 0.2 }}>
            <EventCard {event} onOpen={() => openEvent(event)} onHostClick={() => openPlayerProfile(event.hostId ?? '', { name: event.host })}/>
          </div>
        {/each}
      </div>
    {/if}
  </section>
  {#if hasMoreEvents && loadMoreEvents}
    <button type="button" class="tiny" disabled={eventsLoading || loadingMoreEvents} onclick={loadMoreEvents}>
      {loadingMoreEvents ? 'Loading…' : 'Load more games'}
    </button>
  {/if}
</main>

<style>
  .tournaments-link{display:flex;align-items:center;gap:7px;width:max-content;max-width:100%;min-height:44px;margin:0 0 14px;padding:7px 10px;background:#e9e5ff;border:2px solid #171717;border-radius:14px;box-shadow:-3px 4px #d7d5da;font:800 12px Quicksand,Arial,sans-serif}
</style>
