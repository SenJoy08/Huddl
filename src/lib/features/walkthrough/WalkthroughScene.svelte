<script>
  import { colorForSport } from '#lib/data/sport-colors.js';
  import BottomNav from '#lib/components/BottomNav.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import EventDetails from '#lib/features/events/EventDetails.svelte';
  import EventDiscovery from '#lib/features/events/EventDiscovery.svelte';
  import EventEditor from '#lib/features/events/EventEditor.svelte';
  import MyEventsSheet from '#lib/features/events/MyEventsSheet.svelte';
  import FriendsScreen from '#lib/features/friends/FriendsScreen.svelte';
  import NotificationsSheet from '#lib/features/notifications/NotificationsSheet.svelte';
  import ProfileScreen from '#lib/features/profile/ProfileScreen.svelte';
  import StatsScreen from '#lib/features/stats/StatsScreen.svelte';
  import TournamentBracket from '#lib/features/tournaments/TournamentBracket.svelte';
  import { buildBracket } from '#lib/features/tournaments/bracket.js';
  import { createDiscoveryFilters } from '#lib/features/events/discovery.svelte.js';
  import { eventStartTimestamp } from '#lib/features/events/local-date.js';

  /** @typedef {import('./walkthrough-steps.js').TourStep} TourStep */
  /** @type {{step: TourStep, alternate: boolean, eventList: import('#lib/data/events.js').HuddlEvent[], userEventList: import('#lib/data/events.js').HuddlEvent[], [key:string]: any}} */
  let { step, alternate, eventList, userEventList, session, userProfile, sports, esportsGames,
    skillLevels, avatarColorForId, stats, notifications, friendList, friendCandidates, peopleDirectory } = $props();

  const noop = () => {};
  const filters = createDiscoveryFilters();
  const startsAt = new Date(Date.now() + 86400000).toISOString();
  const sample = {
    id: 'tour-example-football', title: 'Example · Park football', sport: 'Football',
    eventType: /** @type {const} */ ('sport'), color: colorForSport('Football'),
    date: 'Tomorrow · 5:00 PM', dateValue: startsAt.slice(0, 10), time: '17:00', startsAt,
    host: 'Example host', hostId: 'tour-example-host', location: 'Example · Park pitch',
    members: 4, capacity: 8, skill: 'Intermediate', description: 'Walkthrough example',
    visibility: 'Public', status: 'upcoming', hasRequested: false, pendingRequests: 0, isMember: false
  };
  const friendsExample = { id: 'tour-example-player', name: 'Example player', handle: '@example', sports: 'Football', color: 'mint' };
  const notificationExample = {
    id: 'tour-example-notification', title: 'Example · Game updated',
    message: 'A host changed the start time.', time: 'Just now', unread: true
  };
  /** @type {import('#lib/features/tournaments/bracket.js').Tournament} */
  const bracketExample = {
    id: 'tour-bracket', title: 'Example · Tennis knockout', state: 'in_progress',
    players: [{id:'example-a',name:'Example player A'}, {id:'example-b',name:'Example player B'}],
    matches: buildBracket(['example-a','example-b'])
  };

  let recentEvents = $derived(eventList.filter(event => (event.status === 'upcoming' || event.status === 'full') && eventStartTimestamp(event) > Date.now()));
  let demoEvent = $derived(alternate
    ? { ...sample, visibility: 'Private', location: 'Shared after approval' }
    : sample);
  let listedEvents = $derived.by(() => {
    const matching = userEventList.filter(event => alternate ? event.hostId === session.id : event.isMember && event.hostId !== session.id);
    return matching.length ? matching : [{ ...sample, isMember: true }];
  });
  let previewDraft = $state({
    title: 'Example · Weekend match', eventType: 'sport', sport: 'Football', gameId: '', platform: '',
    gameMode: '', dateValue: '', time: '', location: 'Example · Park pitch',
    capacity: 8, skill: 'Intermediate', visibility: 'Public', description: ''
  });

  $effect(() => {
    filters.eventFilterOpen = step.id === 'filters' && alternate;
  });
</script>

<div class="app-shell" data-tour-scene inert aria-hidden="true">
  {#if step.id === 'tournaments' && alternate}
    <main class="screen">
      <header class="toolbar"><h1>{bracketExample.title}</h1></header>
      <TournamentBracket tournament={bracketExample} />
    </main>
  {:else if step.id === 'access'}
    <EventDetails selectedEvent={demoEvent} {avatarColorForId} {eventStartTimestamp}
      closeEvent={noop} openPlayerProfile={noop} isEventHostById={() => false}
      openSelectedEventRating={noop} eventAction="" startEdit={noop} finishSelectedEvent={noop}
      cancelSelectedEvent={noop} openPendingRequestProfile={noop} acceptRequest={noop}
      rejectRequest={noop} leaveSelectedEvent={noop} joinSelectedEvent={noop} />
  {:else if step.screen === 'friends'}
    <FriendsScreen {avatarColorForId} {session} {userProfile} {friendList} {friendCandidates}
      search="" searchQuery="" friendsLoadError="" friendsLoading={false} incomingRequests={[]}
      filteredIncomingRequests={[]} filteredFriends={friendList} friendAction=""
      displayedPeople={peopleDirectory.length ? peopleDirectory : [friendsExample]}
      navigate={noop} focusFormControl={noop} refreshFriends={noop} openPlayerProfile={noop}
      acceptFriendRequest={noop} declineFriendRequest={noop} sendFriendRequest={noop}
      acceptSearchResult={noop} removeFriend={noop} />
  {:else if step.screen === 'stats'}
    <StatsScreen {stats} statsLoading={false} statsLoadError="" refreshStats={noop} />
  {:else if step.screen === 'profile'}
    <ProfileScreen {avatarColorForId} {session} {userProfile} unreadNotifications={notifications.length} eventAction=""
      openProfileEditor={noop} openSportsEditor={noop} openEventsSheet={noop} openAccountSettings={noop}
      openNotificationSettings={noop} openNotifications={noop} openWalkthrough={noop} logout={noop} />
  {:else}
    <EventDiscovery {session} {userProfile} {avatarColorForId} {sports} {esportsGames} {skillLevels}
      discoveryFilters={filters} eventList={recentEvents.length ? recentEvents : [sample]}
      unreadNotifications={notifications.length} eventsLoadError="" eventsLoading={false}
      openNotifications={noop} navigate={noop} focusFormControl={noop} refreshEvents={noop}
      openEvent={noop} openPlayerProfile={noop}>
      {#snippet headerActions()}
        {#if step.id !== 'filters' || !alternate}
          <div class="workspace-actions" role="group" aria-label="Game actions">
            <button type="button" class="workspace-create" data-tour="create-game" aria-label="Create event"><Icon name="plus" size={22} stroke={3}/></button>
          </div>
        {/if}
      {/snippet}
    </EventDiscovery>
  {/if}
  {#if step.id !== 'filters' || !alternate}
    <BottomNav active={step.screen} onNavigate={noop} />
  {/if}
  {#if step.id === 'create' && alternate}
    <EventEditor showCreate={true} showEdit={false} focusFormControl={noop} {sports}
      newEvent={previewDraft} editEvent={previewDraft} {esportsGames} {skillLevels}
      eventSaving={false} creatingEvent={false} saveEdit={noop} create={noop} />
  {:else if step.id === 'events'}
    <MyEventsSheet profileSheet="events" eventsSegment={alternate ? 'hosted' : 'joined'}
      sortedEvents={listedEvents} openEventsSheet={noop} openEvent={noop} />
  {:else if step.id === 'notifications'}
    <NotificationsSheet showNotifications={true} notificationsLoadError="" notificationsLoading={false}
      notifications={notifications.length ? notifications : [notificationExample]} unreadNotifications={notifications.length || 1}
      refreshNotifications={noop} handleNotificationClick={noop} markAllNotificationsRead={noop} />
  {/if}
</div>
