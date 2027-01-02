<script>
  import { eventStartTimestamp } from '#lib/features/events/local-date.js';
  import { createDiscoveryFilters } from '#lib/features/events/discovery.svelte.js';
  import EventDetails from '#lib/features/events/EventDetails.svelte';
  import EventDiscovery from '#lib/features/events/EventDiscovery.svelte';
  import FriendsScreen from '#lib/features/friends/FriendsScreen.svelte';
  import StatsScreen from '#lib/features/stats/StatsScreen.svelte';
  import ProfileScreen from '#lib/features/profile/ProfileScreen.svelte';
  import NotificationsSheet from '#lib/features/notifications/NotificationsSheet.svelte';
  import ChatSheet from '#lib/features/chat/ChatSheet.svelte';
  import RatingsSheet from '#lib/features/ratings/RatingsSheet.svelte';
  import ProfileEditor from '#lib/features/profile/ProfileEditor.svelte';
  import SportsEditor from '#lib/features/profile/SportsEditor.svelte';
  import MyEventsSheet from '#lib/features/events/MyEventsSheet.svelte';
  import AccountSettings from '#lib/features/settings/AccountSettings.svelte';
  import PasswordSheet from '#lib/features/settings/PasswordSheet.svelte';
  import NotificationSettings from '#lib/features/settings/NotificationSettings.svelte';
  import PlayerProfile from '#lib/features/profile/PlayerProfile.svelte';
  import EventEditor from '#lib/features/events/EventEditor.svelte';
  import { createEventChat } from '#lib/features/chat/chat.svelte.js';
  import BottomNav from '#lib/components/BottomNav.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { loadGameCatalog } from '#lib/data/catalog.js';
  import { loadEsportsGames } from '#lib/data/esports.js';
  import { EMPTY_STATS, loadPlayerStats } from '#lib/data/stats.js';
  import { signOut, updatePassword, requestPasswordChangeCode } from '#lib/auth/session.js';
  import {
    DEFAULT_PROFILE,
    loadPublicProfile,
    saveProfileBasics,
    saveProfileSports,
    saveUserSettings,
    saveAccountProfile,
    normalizeProfileHandle
  } from '#lib/data/profile.js';
  import {
    loadSportEvents,
    loadUserEvents,
    createSportEvent,
    createEsportsEvent,
    joinPublicEvent,
    requestPrivateEvent,
    leaveEvent,
    updateSportEvent,
    updateEsportsEvent,
    setEventStatus,
    decideEventJoinRequest,
    loadPendingRequester
  } from '#lib/data/events.js';
  import {
    loadFriends,
    searchPlayers,
    sendFriendRequest as sendFriendRequestToDb,
    respondFriendRequest,
    removeFriend as removeFriendFromDb
  } from '#lib/data/friends.js';
  import { createRatings } from '#lib/features/ratings/ratings.svelte.js';
  import {
    loadNotifications,
    markNotificationRead as markNotificationReadInDb,
    markAllNotificationsRead as markAllNotificationsReadInDb,
    subscribeToNotifications
  } from '#lib/data/notifications.js';
  import { subscribeToHuddlRealtime } from '#lib/data/realtime.js';
  import { onDestroy, onMount, tick } from 'svelte';
  import Walkthrough from '#lib/features/walkthrough/Walkthrough.svelte';
  import WalkthroughScene from '#lib/features/walkthrough/WalkthroughScene.svelte';
  import { createWalkthrough } from '#lib/features/walkthrough/walkthrough.svelte.js';
  import { backOut, cubicIn } from 'svelte/easing';
  import { fade, fly, slide } from 'svelte/transition';
  import { goto, replaceState } from '$app/navigation';

  /** @typedef {{ id: string, sport: string, title: string, startsAt?: string, date: string, dateValue?: string, time?: string, location: string, host: string, hostId?: string, members: number, capacity: number, skill: string, color: string, description: string, visibility?: string, status?: string, pendingRequests?: number, pendingRequestId?: string | null, hasRequested?: boolean, isMember?: boolean, ratingsSubmitted?: boolean, eventType?: 'sport' | 'esports', platform?: string | null, gameMode?: string | null, gameId?: string, tournament?:import('#lib/data/events.js').TournamentBadge, memberProfiles?: { id:string, name:string, handle:string, color:string }[] }} MockEvent */
  /** @typedef {{ games: number, hosted: number, rating: number|null, ratingCount: number, attendance: number|null, sports: { name: string, games: number }[] }} HuddlStats */
  /** @typedef {{ title: string, eventType: 'sport' | 'esports', sport: string, gameId: string, platform: string, gameMode: string, dateValue: string, time: string, location: string, capacity: number, skill: string, visibility: string, description: string, tournament?:boolean, hostPlays?:boolean }} EventForm */

  /** @param {unknown} error @param {string} fallback */
  function userFacingError(error, fallback) {
    const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error ?? '');
    const normalized = message.toLowerCase();

    if (/^(?:typeerror: )?(?:failed to fetch|fetch failed|networkerror|network request failed|load failed)\b/i.test(message)) return 'Check your internet connection and try again.';
    if (/^(?:capacity cannot be lower than the current player count|event location is required|selected sport is unavailable|please wait before requesting again\.|chat is sending too quickly\. try again shortly\.|(?:display name|event title) must contain 1 to 120 characters|(?:bio|phone number|avatar path|event description|event location|platform|game mode) must be \d+ characters or fewer)$/i.test(message)) return message;
    if (normalized.includes('not authenticated') || normalized.includes('jwt') || normalized.includes('session')) return 'Your session has expired. Please log in again.';
    if (normalized.includes('duplicate') || normalized.includes('already exists') || normalized.includes('unique constraint')) return 'That already exists. Try a different value.';
    if (normalized.includes('permission') || normalized.includes('not allowed') || normalized.includes('forbidden')) return 'You do not have permission to do that.';
    if (normalized.includes('cannot be completed before its start time')) return 'You can finish this event after its scheduled start time.';
    if (normalized.includes('only the event host can complete this event')) return 'Only the event host can finish this event.';
    if (normalized.includes('no longer joinable') || normalized.includes('event is full')) return 'This game is no longer available to join.';
    return fallback;
  }

  let active = 'home';
  const discoveryFilters = createDiscoveryFilters();
  /** @type {{id: string, name: string, email: string}} */
  export let session;
  /** @type {import('#lib/data/profile.js').UserProfile | null} */
  export let initialProfile;
  /** @type {string} */
  export let profileError;
  export let tournamentRequested = false;
  const ratings = createRatings(() => session, userFacingError, showNotice, (eventId) => {
    eventList = eventList.map((event) => event.id === eventId ? { ...event, ratingsSubmitted: true } : event);
    if (selectedEvent?.id === eventId) selectedEvent = { ...selectedEvent, ratingsSubmitted: true };
  }, refreshStats);
  const chat = createEventChat(() => session, userFacingError, showNotice);
  let checkingWorkspace = true;
  let destroyed = false;
  let walkthroughOpen = false;
  let showTourOffer = false;
  let previousScroll = 0;
  let eventScroll = 0;
  /** @type {HTMLDivElement | undefined} */
  let workspaceContent;
  /** @type {HTMLElement | null} */
  let previousFocus = null;

  const walkthrough = createWalkthrough({
    accountId: session.id,
    onOpen() {
      showTourOffer = false;
      previousScroll = workspaceContent?.scrollTop ?? 0;
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      walkthroughOpen = true;
    },
    async onClose(outcome) {
      walkthroughOpen = false;
      if (outcome === 'completed') active = 'home';
      await tick();
      if (destroyed) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      workspaceContent?.scrollTo({ top: outcome === 'completed' ? 0 : previousScroll, behavior: 'instant' });
      if (outcome === 'skipped' && previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
      else {
        const title = document.querySelector('.app-shell:not([data-tour-scene]) .screen h1');
        if (title instanceof HTMLElement) {
          title.tabIndex = -1;
          title.focus({preventScroll: true});
        }
      }
      previousFocus = null;
    }
  });

  /** @type {import('#lib/data/events.js').HuddlEvent[]} */
  let eventList = [];
  /** @type {import('#lib/data/events.js').HuddlEvent[]} */
  let userEventList = [];
  /** @type {MockEvent | null} */
  let selectedEvent = null;
  let hasSelectedEvent = false;
  let showCreate = false;
  let showEdit = false;
  let creatingEvent = false;
  let eventSaving = false;
  let eventAction = '';
  let eventLoadVersion = 0;
  let friendAction = '';
  let eventsLoading = true;
  /** @type {import('#lib/data/events.js').DiscoveryOptions} */
  let discoveryOptions = {};
  /** @type {import('#lib/data/events.js').DiscoveryCursor | null} */
  let discoveryCursor = null;
  let loadingMoreEvents = false;
  let eventsLoadError = '';
  let friendsLoading = true;
  let friendsLoadError = '';
  let statsLoadError = '';
  let notificationsLoadError = '';
  let profileLoadError = '';
  let profileSaving = false;
  let profileEditorError = '';
  let sportsEditorError = '';
  let sportsSaving = false;
  let settingsSaving = false;
  let accountSaving = false;
  let accountPhone = '';
  let showNotifications = false;
  /** IDs of games the current user has joined (or hosts). */
  let joinedEventIds = new Set();
  let search = '';
  let notice = '';
  /** @type {ReturnType<typeof setTimeout> | null} */
  let noticeTimer = null;

  /** @param {string} message */
  function showNotice(message) {
    if (destroyed) return;
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    notice = message;
    noticeTimer = setTimeout(() => {
      notice = '';
      noticeTimer = null;
    }, 4500);
  }
  /** @type {{ value: string, label: string }[]} */
  let dateOptions = [];
  /** @type {EventForm} */
  let newEvent = emptyEventForm();
  let eventEditorError = '';
  /** @type {EventForm} */
  let editEvent = emptyEventForm();
  /** @typedef {{ id: string, name: string, handle: string, sports: string, status: string, color: string }} MockFriend */
  /** @typedef {{ id: string, name: string, handle: string, bio: string, sports: string[], skills: string[], phone?: string, color: string, stats: HuddlStats|null, relation?: string, status?: string }} PublicPlayerProfile */
  /** @typedef {{ name?: string, handle?: string, bio?: string, sports?: string|string[], skills?: string[], color?: string, relation?: string, status?: string }} PublicPlayerProfileFallback */
  /** @typedef {{ name: string, handle: string, bio: string, sports: string[], skills: string[], phone?: string, settings?: { showContact?: boolean, eventNotifications?: boolean, friendNotifications?: boolean, ratingNotifications?: boolean } }} MockProfile */
  /** @typedef {{ id: string, name: string, handle: string, sports: string, color: string, relation?: 'none' | 'friend' | 'incoming' | 'outgoing', requestId?: string }} FriendCandidate */
  /** @typedef {{ id: string, name: string, handle: string, sports: string, color: string, relation: 'none' | 'friend' | 'incoming' | 'outgoing', requestId?: string }} FriendSearchPerson */
  /** @typedef {{ id: string, name: string, handle: string, sports: string, color: string, senderId: string }} IncomingFriendRequest */
  /** @type {MockFriend[]} */
  let friendList = [];
  /** @type {FriendCandidate[]} */
  let friendCandidates = [];
  /** @type {FriendSearchPerson[]} */
  let peopleDirectory = [];
  /** @type {import('#lib/data/friends.js').FriendSearchPerson[]} */
  let playerSearchResults = [];
  let playerSearchError = false;
  let playerSearchLoading = false;
  let playerSearchVersion = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let playerSearchTimer;
  /** @type {IncomingFriendRequest[]} */
  let incomingRequests = [];
  /** @type {PublicPlayerProfile | null} */
  let selectedPlayerProfile = null;
  let playerProfileLoading = false;
  // Ignore results from profile requests that have been superseded or closed.
  let playerProfileLoadVersion = 0;
  /** @type {MockProfile} */
  let userProfile = initialProfile ?? { ...DEFAULT_PROFILE };
  /** @type {'profile' | 'sports' | 'account' | 'notifications' | 'events' | null} */
  let profileSheet = null;
  /** @type {'joined' | 'hosted'} */
  let eventsSegment = 'joined';
  /** @type {{ name: string, handle: string, bio: string }} */
  let profileDraft = { name: DEFAULT_PROFILE.name, handle: DEFAULT_PROFILE.handle, bio: DEFAULT_PROFILE.bio };
    /** @type {string[]} */
  let sportsDraft = [];
  /** @type {Record<string, string>} */
  let skillsDraft = {};
  let settingsDraft = { showContact: false, eventNotifications: true, friendNotifications: true, ratingNotifications: true };
  /** @type {HuddlStats} */
  let stats = { ...EMPTY_STATS, sports: [] };
  let statsLoading = true;
  /** @typedef {{ id: string, type: string, title: string, eventId?: string | null, friendRequestId?: string | null, message: string, time: string, createdAt: string, unread: boolean }} HuddlNotification */
  /** @type {HuddlNotification[]} */
  let notifications = [];
  let notificationsLoading = false;
  let passwordSheetOpen = false;
  let passwordDraft = { password: '', confirmPassword: '', nonce: '' };
  let passwordSaving = false;
  /** @type {(() => void) | null} */
  let notificationUnsubscribe = null;
  /** @type {(() => void) | null} */
  let realtimeUnsubscribe = null;
  /** @type {(() => void) | null} */
  let visibilityCleanup = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let liveRefreshTimer = null;
  let liveEventsQueued = false;
  let liveFriendsQueued = false;
  let liveRefreshRunning = false;
  let sports = ['All'];
  /** @type {{ id: string, slug: string, name: string, platform?: string | null }[]} */
  let esportsGames = [];
  const DEFAULT_SKILL_LEVELS = ['Beginner', 'Amateur', 'Intermediate', 'Seasoned', 'Professional'];
  /** @type {string[]} */
  let skillLevels = [...DEFAULT_SKILL_LEVELS];
  onMount(async () => {
    showTourOffer = walkthrough.offerPending();
    if (profileError) showNotice(profileError);
    const userId = session.id;
    try {
      dateOptions = buildDateOptions();
      const results = await Promise.allSettled([
        loadGameCatalog(), loadEsportsGames(), loadNotifications(userId),
        refreshEvents(userId), refreshFriends(userId), refreshStats(userId)
      ]);
      if (destroyed) return;
      const [catalog, games, initialNotifications] = results;
      if (catalog.status === 'fulfilled') {
        sports = catalog.value.sports;
        skillLevels = catalog.value.skillLevels.length ? catalog.value.skillLevels : [...DEFAULT_SKILL_LEVELS];
      } else showNotice('Could not load the sports catalog.');
      if (games.status === 'fulfilled') esportsGames = games.value;
      if (initialNotifications.status === 'fulfilled') notifications = initialNotifications.value;
      notificationUnsubscribe = subscribeToNotifications(userId, (notification) => {
        notifications = notification.unread
          ? [notification, ...notifications.filter((item) => item.id !== notification.id)].slice(0, 50)
          : notifications.filter((item) => item.id !== notification.id);
      });
      if (destroyed) return;
      realtimeUnsubscribe = subscribeToHuddlRealtime(userId, {
        onEventsChange: () => queueLiveRefresh('events'),
        onFriendsChange: () => queueLiveRefresh('friends'),
        onStatus: (status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn('Huddl realtime status:', status);
          }
        }
      });

      const refreshWhenVisible = () => {
        if (document.visibilityState === 'visible') {
          queueLiveRefresh('events');
          queueLiveRefresh('friends');
          void refreshNotifications();
        }
      };

      window.addEventListener('focus', refreshWhenVisible);
      document.addEventListener('visibilitychange', refreshWhenVisible);

      const cleanupVisibilityListeners = () => {
        window.removeEventListener('focus', refreshWhenVisible);
        document.removeEventListener('visibilitychange', refreshWhenVisible);
      };

      visibilityCleanup = cleanupVisibilityListeners;
    } catch (loadError) {
      console.error('Failed to load Huddl:', loadError);
      showNotice(loadError instanceof Error ? loadError.message : 'Could not load Huddl data');
    }

    if (!dateOptions.length) dateOptions = buildDateOptions();
    checkingWorkspace = false;
  });

  $: if (!checkingWorkspace && !walkthroughOpen && tournamentRequested) {
    startCreate(true);
    replaceState('/', {});
  }

  $: unreadNotifications = notifications.filter((item) => item.unread).length;
  $: searchQuery = search.trim().toLowerCase().replace(/^@+/, '');
  $: filteredFriends = friendList.filter((friend) => {
    if (!searchQuery) return true;
    return `${friend.name} ${friend.handle.replace(/^@+/, '')} ${friend.sports}`.toLowerCase().includes(searchQuery);
  });
  $: filteredIncomingRequests = incomingRequests.filter((request) => {
    if (!searchQuery) return true;
    return `${request.name} ${request.handle.replace(/^@+/, '')} ${request.sports}`.toLowerCase().includes(searchQuery);
  });
  $: displayedPeople = searchQuery ? playerSearchResults : friendCandidates;
  $: schedulePlayerSearch(searchQuery);
  $: chatEvents = userEventList.filter((event) => joinedEventIds.has(event.id) && event.status !== 'completed' && event.status !== 'cancelled');
  $: hasActiveChats = chatEvents.length > 0;
  $: visibleEvents = eventsSegment === 'hosted'
    ? userEventList.filter((event) => event.hostId === session?.id)
    : userEventList.filter((event) => event.isMember && event.hostId !== session?.id);
  $: sortedEvents = [...visibleEvents].sort((a, b) => {
    const rankA = a.status === 'cancelled' ? 2 : a.status === 'completed' ? 1 : 0;
    const rankB = b.status === 'cancelled' ? 2 : b.status === 'completed' ? 1 : 0;
    if (rankA !== rankB) return rankA - rankB;
    return `${a.dateValue ?? ''}T${a.time ?? ''}`.localeCompare(`${b.dateValue ?? ''}T${b.time ?? ''}`);
  });

  /** @param {string} eventHostId */
  function isEventHostById(eventHostId) {
    return Boolean(session?.id && eventHostId === session.id);
  }

  /** @param {string | undefined} [userId] */
  async function refreshEvents(userId = session?.id) {
    if (!userId || destroyed) return;
    const loadVersion = ++eventLoadVersion;
    eventsLoading = true;
    eventsLoadError = '';

    const results = await Promise.allSettled([
      loadSportEvents(userId, discoveryOptions),
      loadUserEvents(userId)
    ]);
    if (destroyed || loadVersion !== eventLoadVersion) return;

    const [discoveryResult, userResult] = results;
    if (discoveryResult.status === 'fulfilled') {
      eventList = discoveryResult.value.events;
      discoveryCursor = discoveryResult.value.cursor;
    } else {
      console.error('Failed to load discovery events:', discoveryResult.reason);
      eventsLoadError = userFacingError(discoveryResult.reason, 'Could not load games right now.');
    }

    if (userResult.status === 'fulfilled') {
      userEventList = userResult.value;
    } else {
      console.error('Failed to load user events:', userResult.reason);
    }

    joinedEventIds = new Set(
      [...eventList, ...userEventList]
        .filter((event) => event.isMember || event.hostId === userId)
        .map((event) => event.id)
    );

    if (selectedEvent) {
      const refreshedSelected = [...eventList, ...userEventList].find((event) => event.id === selectedEvent?.id);
      if (refreshedSelected) selectedEvent = refreshedSelected;
      else if (discoveryResult.status === 'fulfilled' && userResult.status === 'fulfilled') closeEvent();
    }

    eventsLoading = false;
  }

  /** @param {import('#lib/data/events.js').DiscoveryOptions} options */
  function applyDiscoveryFilters(options) {
    if (JSON.stringify(options) === JSON.stringify(discoveryOptions)) return;
    discoveryOptions = options;
    discoveryCursor = null;
    void refreshEvents();
  }

  async function loadMoreEvents() {
    if (!session?.id || !discoveryCursor || eventsLoading || loadingMoreEvents) return;
    const version = eventLoadVersion;
    loadingMoreEvents = true;
    try {
      const page = await loadSportEvents(session.id, discoveryOptions, discoveryCursor);
      if (destroyed || version !== eventLoadVersion) return;
      const known = new Set(eventList.map(event => event.id));
      eventList = [...eventList, ...page.events.filter(event => !known.has(event.id))];
      discoveryCursor = page.cursor;
    } catch (error) {
      if (version === eventLoadVersion) showNotice(userFacingError(error, 'Could not load more games.'));
    } finally {
      loadingMoreEvents = false;
    }
  }

  async function refreshStats(userId = session?.id) {
    if (!userId) return;
    statsLoading = true;
    statsLoadError = '';
    try {
      stats = await loadPlayerStats(userId);
    } catch (statsError) {
      console.error('Failed to load stats:', statsError);
      statsLoadError = userFacingError(statsError, 'Could not load your stats right now.');
    } finally {
      statsLoading = false;
    }
  }

  /** @param {string} query @param {boolean} [keepResults] */
  function schedulePlayerSearch(query, keepResults = false) {
    clearTimeout(playerSearchTimer);
    const version = ++playerSearchVersion;
    if (!keepResults) playerSearchResults = [];
    playerSearchError = false;
    playerSearchLoading = Boolean(query);
    if (!query) return;
    playerSearchTimer = setTimeout(async () => {
      try {
        const results = await searchPlayers(query);
        if (!destroyed && version === playerSearchVersion) playerSearchResults = results;
      } catch (error) {
        if (!destroyed && version === playerSearchVersion) playerSearchError = true;
      } finally {
        if (!destroyed && version === playerSearchVersion) playerSearchLoading = false;
      }
    }, 250);
  }

  async function refreshFriends(userId = session?.id) {
    if (!userId) return;
    friendsLoading = true;
    friendsLoadError = '';
    try {
      const friendData = await loadFriends(userId);
      friendList = friendData.friends;
      friendCandidates = friendData.candidates;
      peopleDirectory = friendData.people;
      if (searchQuery) schedulePlayerSearch(searchQuery, true);
      incomingRequests = friendData.incomingRequests;
    } catch (friendsError) {
      console.error('Failed to load friends:', friendsError);
      friendsLoadError = userFacingError(friendsError, 'Could not load friends right now.');
    } finally {
      friendsLoading = false;
    }
  }

  /** @param {'events' | 'friends'} kind */
  function queueLiveRefresh(kind) {
    if (kind === 'events') liveEventsQueued = true;
    if (kind === 'friends') liveFriendsQueued = true;
    if (liveRefreshTimer !== null) return;

    liveRefreshTimer = setTimeout(async () => {
      liveRefreshTimer = null;
      if (liveRefreshRunning) return;

      liveRefreshRunning = true;
      const refreshEventsNow = liveEventsQueued;
      const refreshFriendsNow = liveFriendsQueued;
      liveEventsQueued = false;
      liveFriendsQueued = false;

      try {
        if (refreshEventsNow) await refreshEvents();
        if (refreshFriendsNow) await refreshFriends();
      } catch (liveError) {
        console.error('Live Huddl refresh failed:', liveError);
      } finally {
        liveRefreshRunning = false;
        if (liveEventsQueued || liveFriendsQueued) queueLiveRefresh(liveEventsQueued ? 'events' : 'friends');
      }
    }, 180);
  }


  /** @returns {EventForm} */
  function emptyEventForm() {
    return { title: '', eventType: 'sport', sport: 'Football', gameId: '', platform: '', gameMode: '', dateValue: '', time: '', location: '', capacity: 6, skill: 'Intermediate', visibility: 'Public', description: '' };
  }

  function buildDateOptions() {
    const options = [];
    const base = new Date();
    for (let i = 0; i < 30; i += 1) {
      const date = new Date(base);
      date.setHours(12, 0, 0, 0);
      date.setDate(base.getDate() + i);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      options.push({ value, label });
    }
    return options;
  }


  const timeOptions = Array.from({ length: 35 }, (_, index) => {
    const totalMinutes = 6 * 60 + index * 30;
    const hour = Math.floor(totalMinutes / 60);
    const minute = totalMinutes % 60;
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return { value: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, label: `${displayHour}:${String(minute).padStart(2, '0')} ${period}` };
  });

  /** @param {string} id */
  function navigate(id) {
    if (id !== 'home' && id !== 'friends' && id !== 'stats' && id !== 'profile') return;
    if (ratings.state.submitting) return;
    active = id;
    workspaceContent?.scrollTo({ top: 0, behavior: 'instant' });
    if (id === 'stats' && session?.id) void refreshStats(session.id);
    hasSelectedEvent = false;
    selectedEvent = null;
    playerProfileLoadVersion += 1;
    selectedPlayerProfile = null;
    playerProfileLoading = false;
    profileLoadError = '';
    showCreate = false;
    showEdit = false;
    showNotifications = false;
    ratings.closeRatingSheet();
    chat.close();
    profileSheet = null;
    passwordSheetOpen = false;
    passwordDraft = { password: '', confirmPassword: '', nonce: '' };
    discoveryFilters.homeSportsOpen = false;
    discoveryFilters.homeEsportsOpen = false;
  }


  /** @param {MockEvent} event */
  function openEvent(event) {
    eventScroll = workspaceContent?.scrollTop ?? 0;
    profileSheet = null;
    selectedEvent = event;
    hasSelectedEvent = true;
    void tick().then(() => workspaceContent?.scrollTo({ top: 0, behavior: 'instant' }));
  }

  /** @param {'joined' | 'hosted'} segment */
  function openEventsSheet(segment = 'joined') {
    eventsSegment = segment;
    profileSheet = 'events';
  }

  function closeEvent() {
    hasSelectedEvent = false;
    selectedEvent = null;
    showEdit = false;
    void tick().then(() => workspaceContent?.scrollTo({ top: eventScroll, behavior: 'instant' }));
  }

  /** @param {PointerEvent | TouchEvent} event */
  function focusFormControl(event) {
    const element = /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null} */ (event.currentTarget);
    if (!element || typeof element.focus !== 'function') return;
    window.setTimeout(() => {
      if (document.activeElement !== element) element.focus({ preventScroll: true });
    }, 0);
  }

  async function logout() {
    if (eventAction === 'logout') return;
    eventAction = 'logout';
    const { error } = await signOut();
    if (error) {
      showNotice(userFacingError(error, 'Could not save that change.'));
      eventAction = '';
      return;
    }
    goto('/login');
  }

  function updateSelectedEvent() {
    if (!selectedEvent) return;
    eventList = [...eventList];
  }

  async function joinSelectedEvent() {
    if (eventAction || !selectedEvent || selectedEvent.status === 'cancelled' || selectedEvent.status === 'completed') return;
    if (eventStartTimestamp(selectedEvent) <= Date.now()) {
      showNotice('This event has already started');
      return;
    }
    if (selectedEvent.status === 'full') {
      showNotice('This game is full');
      return;
    }
    eventAction = 'join';
    try {
      if (selectedEvent.visibility === 'Private') {
        const result = await requestPrivateEvent(selectedEvent.id);
        showNotice(result === 'full'
          ? 'This game is full'
          : result === 'already_member'
            ? 'You are already in this game'
            : result === 'already_pending'
              ? 'Your join request is already pending'
              : 'Join request sent');
      } else {
        const result = await joinPublicEvent(selectedEvent.id);
        showNotice(result === 'full' ? 'This game is full' : result === 'already_member' ? 'You are already in this game' : 'You joined the game');
      }
      await refreshEvents();
    } catch (joinError) {
      showNotice(userFacingError(joinError, 'Could not join this game.'));
    } finally {
      eventAction = '';
    }
  }

  async function leaveSelectedEvent() {
    if (eventAction || !selectedEvent || isEventHostById(selectedEvent.hostId ?? '')) return;
    eventAction = 'leave';
    try {
      const result = await leaveEvent(selectedEvent.id);
      showNotice(result === 'not_member' ? 'You are not in this game' : 'You left the game');
      await refreshEvents();
    } catch (leaveError) {
      showNotice(userFacingError(leaveError, 'Could not leave this game.'));
    } finally {
      eventAction = '';
    }
  }

  function startCreate(tournament = false) {
    eventEditorError = '';
    newEvent = emptyEventForm();
    newEvent.gameId = esportsGames[0]?.id ?? '';
    newEvent.tournament = tournament;
    newEvent.hostPlays = true;
    showCreate = true;
  }

  async function create() {
    if (creatingEvent) return;
    eventEditorError = '';
    creatingEvent = true;
    const draft = { ...newEvent };
    const hostedTournament = draft.tournament && draft.eventType === 'sport';

    try {
      const eventId = draft.eventType === 'esports'
        ? await createEsportsEvent(draft)
        : await createSportEvent(draft);
      showCreate = false;
      newEvent = emptyEventForm();
      if (hostedTournament) {
        await goto('/tournaments?event=' + eventId);
        return;
      }
      active = 'home';
      discoveryFilters.filter = 'All';
      discoveryFilters.eventSearch = '';
      discoveryFilters.eventTimeFilter = 'all';
      discoveryFilters.eventAvailabilityFilter = 'all';
      discoveryFilters.eventSkillFilter = 'all';
      await refreshEvents();
      showNotice('Event created');
    } catch (createError) {
      eventEditorError = userFacingError(createError, 'Couldn’t create your game. Your draft is still here. Try again.');
    } finally {
      creatingEvent = false;
    }
  }

  /** @param {MockEvent | null} event */
  function startEdit(event) {
    if (!event) return;
    eventEditorError = '';
    const [datePart, timePart] = event.date.split(', ');
    const option = dateOptions.find((item) => item.label === datePart);
    editEvent = {
      title: event.title,
      eventType: event.eventType ?? 'sport',
      sport: event.eventType === 'sport' ? event.sport : 'Football',
      gameId: event.gameId ?? '',
      platform: event.platform ?? '',
      gameMode: event.gameMode ?? '',
      dateValue: event.dateValue ?? option?.value ?? '',
      time: event.time ?? timeOptions.find((item) => item.label === timePart)?.value ?? '',
      location: event.location,
      capacity: event.capacity,
      skill: event.skill,
      visibility: event.visibility ?? 'Public',
      description: event.description,
      tournament: Boolean(event.tournament),
      hostPlays: event.tournament?.host_plays !== false
    };
    showEdit = true;
  }

  async function saveEdit() {
    if (eventSaving || !selectedEvent) return;
    eventEditorError = '';
    eventSaving = true;
    try {
      if (selectedEvent.eventType === 'esports') await updateEsportsEvent(selectedEvent.id, editEvent);
      else await updateSportEvent(selectedEvent.id, {
        ...editEvent, capacity: Number(editEvent.capacity) + (editEvent.hostPlays === false ? 1 : 0)
      });
      await refreshEvents();
      showEdit = false;
      showNotice('Event updated');
    } catch (updateError) {
      eventEditorError = userFacingError(updateError, 'Couldn’t save changes. Your edits are still here. Try again.');
    } finally {
      eventSaving = false;
    }
  }

  async function cancelSelectedEvent() {
    if (eventAction || !selectedEvent || !isEventHostById(selectedEvent.hostId ?? '')) return;
    eventAction = 'cancel';
    try {
      await setEventStatus(selectedEvent.id, 'cancelled');
      await refreshEvents();
      hasSelectedEvent = false;
      showNotice('Event cancelled');
    } catch (cancelError) {
      showNotice(userFacingError(cancelError, 'Could not cancel this game.'));
    } finally {
      eventAction = '';
    }
  }

  async function finishSelectedEvent() {
    const eventToFinish = selectedEvent;
    if (eventAction || !eventToFinish || !isEventHostById(eventToFinish.hostId ?? '')) return;

    // The completion RPC rejects events that have not reached their scheduled start.
    if (eventStartTimestamp(eventToFinish) > Date.now()) {
      showNotice('You can finish this event after its scheduled start time.');
      return;
    }

    eventAction = 'finish';
    try {
      const result = await setEventStatus(eventToFinish.id, 'completed');
      if (result !== 'completed') throw new Error('The event was not marked as completed.');

      const completedEvent = { ...eventToFinish, status: 'completed', ratingsSubmitted: false };
      await Promise.all([refreshEvents(), refreshStats()]);
      hasSelectedEvent = false;

      // The event is complete even when there are no other players to rate or
      // the rating sheet cannot load. Do not turn a successful completion into
      // a failed finish action because of a separate rating UI issue.
      const ratingOpened = await ratings.openRating(completedEvent);
      if (ratingOpened) showNotice('Event marked complete');
      else if (!ratings.state.open && !notice) showNotice('Event marked complete');
    } catch (finishError) {
      showNotice(userFacingError(finishError, 'Could not finish this game.'));
    } finally {
      eventAction = '';
    }
  }

  async function acceptRequest() {
    if (eventAction || !selectedEvent || !selectedEvent.pendingRequests || !selectedEvent.pendingRequestId) return;
    eventAction = 'accept-request';
    try {
      const decision = await decideEventJoinRequest(selectedEvent.pendingRequestId, true);
      await refreshEvents();
      showNotice(decision === 'full' ? 'Event is full; request was declined' : 'Request accepted');
    } catch (acceptError) {
      showNotice(userFacingError(acceptError, 'Could not accept the request.'));
    } finally {
      eventAction = '';
    }
  }

  async function rejectRequest() {
    if (eventAction || !selectedEvent || !selectedEvent.pendingRequests || !selectedEvent.pendingRequestId) return;
    eventAction = 'reject-request';
    try {
      await decideEventJoinRequest(selectedEvent.pendingRequestId, false);
      await refreshEvents();
      showNotice('Request declined');
    } catch (rejectError) {
      showNotice(userFacingError(rejectError, 'Could not decline the request.'));
    } finally {
      eventAction = '';
    }
  }

  async function openPendingRequestProfile() {
    const requestId = selectedEvent?.pendingRequestId;
    if (!requestId) return;

    try {
      const requesterId = await loadPendingRequester(requestId);
      if (!destroyed && selectedEvent?.pendingRequestId === requestId) await openPlayerProfile(requesterId);
    } catch (requestError) {
      showNotice(userFacingError(requestError, 'Could not open the requester profile.'));
    }
  }

  function openSelectedEventRating() {
    if (selectedEvent) void ratings.openRating(selectedEvent);
  }

  async function refreshNotifications() {
    if (!session) return;
    notificationsLoading = true;
    notificationsLoadError = '';
    try {
      notifications = await loadNotifications(session.id);
    } catch (notificationError) {
      console.error('Failed to refresh notifications:', notificationError);
      notificationsLoadError = userFacingError(notificationError, 'Could not load notifications right now.');
    } finally {
      notificationsLoading = false;
    }
  }

  async function openNotifications() {
    if (ratings.state.submitting) return;
    ratings.closeRatingSheet();
    showNotifications = true;
    await refreshNotifications();
  }

  /** @param {HuddlNotification} item */
  async function handleNotificationClick(item) {
    await markNotificationRead(item.id);

    const linkedEvent = item.eventId
      ? [...userEventList, ...eventList].find((event) => event.id === item.eventId)
      : null;

    showNotifications = false;

    if (linkedEvent) {
      openEvent(linkedEvent);
      return;
    }

    if (item.type.startsWith('friend_')) {
      active = 'friends';
    }
  }

  /** @param {string} id */
  async function markNotificationRead(id) {
    const previous = notifications;
    notifications = notifications.filter((item) => item.id !== id);

    try {
      await markNotificationReadInDb(id);
    } catch (notificationError) {
      console.error('Failed to mark notification read:', notificationError);
      notifications = previous;
      showNotice(userFacingError(notificationError, 'Could not update the notification.'));
    }
  }

  async function markAllNotificationsRead() {
    const previous = notifications;
    notifications = [];

    try {
      await markAllNotificationsReadInDb();
    } catch (notificationError) {
      console.error('Failed to mark all notifications read:', notificationError);
      notifications = previous;
      showNotice(userFacingError(notificationError, 'Could not update notifications.'));
    }
  }

  onDestroy(() => {
    clearTimeout(playerSearchTimer);
    destroyed = true;
    chat.close();
    if (noticeTimer !== null) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }
    playerProfileLoadVersion += 1;
    ratings.destroy();
    notificationUnsubscribe?.();
    notificationUnsubscribe = null;
    realtimeUnsubscribe?.();
    realtimeUnsubscribe = null;
    visibilityCleanup?.();
    visibilityCleanup = null;
    if (liveRefreshTimer !== null) {
      clearTimeout(liveRefreshTimer);
      liveRefreshTimer = null;
    }
  });

  /** @param {FriendCandidate} candidate */
  async function sendFriendRequest(candidate) {
    const key = `send:${candidate.id}`;
    if (friendAction) return;
    friendAction = key;
    let result;
    try {
      result = await sendFriendRequestToDb(candidate.id);
    } catch (requestError) {
      console.error('Send friend request failed:', requestError);
      showNotice(userFacingError(requestError, 'Could not send the friend request.'));
      friendAction = '';
      return;
    }
    if (result === 'incoming_pending') showNotice(`${candidate.name} already sent you a request`);
    else if (result === 'already_friend') showNotice(`You are already friends with ${candidate.name}`);
    else if (result === 'already_pending') showNotice(`Request already sent to ${candidate.name}`);
    else if (result === 'sent') showNotice(`Request sent to ${candidate.name}`);
    else showNotice(`Request status: ${result}`);
    if (session) {
      try {
        await refreshFriends(session.id);
      } catch (refreshError) {
        console.error('Friend list refresh failed after request:', refreshError);
      }
    }
    friendAction = '';
  }

  /** @param {FriendCandidate} candidate */
  async function acceptSearchResult(candidate) {
    const requestId = candidate.requestId;
    if (!requestId) return;

    await acceptFriendRequest({
      id: requestId,
      name: candidate.name,
      handle: candidate.handle,
      sports: candidate.sports,
      color: candidate.color,
      senderId: candidate.id
    });
  }

  /** @param {IncomingFriendRequest} request */
  async function acceptFriendRequest(request) {
    const key = `accept:${request.id}`;
    if (friendAction) return;
    friendAction = key;
    try {
      await respondFriendRequest(request.id, true);
      if (session) await refreshFriends(session.id);
      showNotice(`${request.name} is now your friend`);
    } catch (requestError) {
      showNotice(userFacingError(requestError, 'Could not accept the friend request.'));
    } finally {
      friendAction = '';
    }
  }

  /** @param {IncomingFriendRequest} request */
  async function declineFriendRequest(request) {
    const key = `decline:${request.id}`;
    if (friendAction) return;
    friendAction = key;
    try {
      await respondFriendRequest(request.id, false);
      if (session) await refreshFriends(session.id);
      showNotice('Request declined');
    } catch (requestError) {
      showNotice(userFacingError(requestError, 'Could not decline the friend request.'));
    } finally {
      friendAction = '';
    }
  }

  /** @param {MockFriend} friend */
  async function removeFriend(friend) {
    const key = `remove:${friend.id}`;
    if (friendAction) return;
    friendAction = key;
    try {
      await removeFriendFromDb(friend.id);
      if (session) await refreshFriends(session.id);
      selectedPlayerProfile = null;
      playerProfileLoading = false;
      showNotice(`${friend.name} removed from friends`);
    } catch (removeError) {
      showNotice(userFacingError(removeError, 'Could not remove this friend.'));
    } finally {
      friendAction = '';
    }
  }

  /** @param {string} id */
  function avatarColorForId(id) {
    const colors = ['blue', 'peach', 'lavender', 'mint'];
    let hash = 0;
    for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0;
    return colors[Math.abs(hash) % colors.length];
  }

  function retrySelectedPlayerProfile() {
    const profile = selectedPlayerProfile;
    if (!profile) return;
    openPlayerProfile(profile.id, profile);
  }

  /**
   * @param {string} playerId
   * @param {PublicPlayerProfileFallback} [fallback]
   */
  async function openPlayerProfile(playerId, fallback = {}) {
    if (!playerId) return;
    const loadVersion = ++playerProfileLoadVersion;

    const safeFallback = fallback;

    if (playerId === session?.id) {
      selectedPlayerProfile = null;
      playerProfileLoading = false;
      profileLoadError = '';
      chat.close();
      active = 'profile';
      hasSelectedEvent = false;
      selectedEvent = null;
      ratings.closeRatingSheet();
      return;
    }

    selectedPlayerProfile = {
      id: playerId,
      name: safeFallback.name ?? 'Player',
      handle: safeFallback.handle ?? '@player',
      bio: safeFallback.bio ?? 'Always down for a game.',
      sports: Array.isArray(safeFallback.sports) ? safeFallback.sports : String(safeFallback.sports ?? '').split(' · ').filter(Boolean),
      skills: Array.isArray(safeFallback.skills) ? safeFallback.skills : [],
      color: safeFallback.color ?? avatarColorForId(playerId),
      stats: null,
      phone: '',
      relation: safeFallback.relation,
      status: safeFallback.status
    };
    playerProfileLoading = true;
    profileLoadError = '';

    try {
      const [profile, playerStats] = await Promise.all([
        loadPublicProfile(playerId),
        loadPlayerStats(playerId)
      ]);

      if (loadVersion !== playerProfileLoadVersion || selectedPlayerProfile?.id !== playerId) return;
      if (!profile) throw new Error('This player profile is unavailable.');
      selectedPlayerProfile = {
        ...selectedPlayerProfile,
        ...profile,
        color: safeFallback.color ?? avatarColorForId(playerId),
        stats: playerStats
      };
    } catch (profileError) {
      if (loadVersion !== playerProfileLoadVersion || selectedPlayerProfile?.id !== playerId) return;
      profileLoadError = userFacingError(profileError, 'Could not load this player profile right now.');
      showNotice(profileLoadError);
    } finally {
      if (loadVersion === playerProfileLoadVersion) playerProfileLoading = false;
    }
  }

  function closePlayerProfile() {
    playerProfileLoadVersion += 1;
    selectedPlayerProfile = null;
    playerProfileLoading = false;
    profileLoadError = '';
  }

  function openProfileEditor() {
    profileDraft = { name: userProfile.name, handle: userProfile.handle, bio: userProfile.bio };
    profileEditorError = '';
    profileSheet = 'profile';
  }


  async function saveProfileEditor() {
    if (profileSaving || !session) return;

    const name = profileDraft.name.trim();
    if (!name) {
      profileEditorError = 'Enter your name.';
      return;
    }

    profileSaving = true;
    profileEditorError = '';
    try {
      const handle = normalizeProfileHandle(profileDraft.handle);
      const bio = profileDraft.bio.trim() || 'Always down for a game.';
      const { error } = await saveProfileBasics(session.id, { name, handle, bio });
      if (error) throw error;

      userProfile = { ...userProfile, name, handle, bio };
      session = { ...session, name };
      profileSheet = null;
      showNotice('Profile updated');
    } catch (saveError) {
      profileEditorError = userFacingError(saveError, 'Could not save your profile. Please try again.');
    } finally {
      profileSaving = false;
    }
  }

  function openSportsEditor() {
    sportsDraft = [...userProfile.sports];
    skillsDraft = Object.fromEntries(userProfile.sports.map((sport, index) => [sport, userProfile.skills[index] ?? 'Intermediate']));
    sportsEditorError = '';
    profileSheet = 'sports';
  }

  /** @param {string} sport */
  function toggleProfileSport(sport) {
    if (sportsDraft.includes(sport)) {
      sportsDraft = sportsDraft.filter((item) => item !== sport);
      const next = { ...skillsDraft };
      delete next[sport];
      skillsDraft = next;
      return;
    }
    sportsDraft = [...sportsDraft, sport];
    skillsDraft = { ...skillsDraft, [sport]: 'Intermediate' };
  }

  async function saveSportsEditor() {
    if (sportsSaving || !session) return;

    sportsSaving = true;
    sportsEditorError = '';
    try {
      const { error } = await saveProfileSports(sportsDraft, skillsDraft);
      if (error) throw error;

      userProfile = {
        ...userProfile,
        sports: [...sportsDraft],
        skills: sportsDraft.map((sport) => skillsDraft[sport] ?? 'Intermediate')
      };
      profileSheet = null;
      showNotice('Sports updated');
    } catch (saveError) {
      sportsEditorError = userFacingError(saveError, 'Could not save your sports and skill levels. Please try again.');
    } finally {
      sportsSaving = false;
    }
  }

  function openAccountSettings() {
    accountPhone = userProfile.phone ?? '';
    profileSheet = 'account';
  }

  function openNotificationSettings() {
    settingsDraft = {
      showContact: userProfile.settings?.showContact ?? false,
      eventNotifications: userProfile.settings?.eventNotifications ?? true,
      friendNotifications: userProfile.settings?.friendNotifications ?? true,
      ratingNotifications: userProfile.settings?.ratingNotifications ?? true
    };
    profileSheet = 'notifications';
  }

  async function saveSettings() {
    if (settingsSaving || !session) return;
    settingsSaving = true;
    try {
      const { error } = await saveUserSettings({
        eventNotifications: settingsDraft.eventNotifications,
        friendNotifications: settingsDraft.friendNotifications,
        ratingNotifications: settingsDraft.ratingNotifications,
        showContact: settingsDraft.showContact
      });
      if (error) throw error;

      userProfile = { ...userProfile, settings: { ...settingsDraft } };
      profileSheet = null;
      showNotice('Settings saved');
    } catch (saveError) {
      showNotice(userFacingError(saveError, 'Could not save your settings.'));
    } finally {
      settingsSaving = false;
    }
  }

  function openPasswordSheet() {
    passwordDraft = { password: '', confirmPassword: '', nonce: '' };
    passwordSheetOpen = true;
    profileSheet = null;
  }

  function closePasswordSheet() {
    if (passwordSaving) return;
    passwordSheetOpen = false;
    passwordDraft = { password: '', confirmPassword: '', nonce: '' };
  }

  async function sendPasswordCode() {
    if (passwordSaving) return;
    passwordSaving = true;
    try {
      const { error } = await requestPasswordChangeCode();
      if (error) throw error;
      showNotice('Check your email for a verification code.');
    } catch (error) {
      showNotice(userFacingError(error, 'Could not send a verification code.'));
    } finally {
      passwordSaving = false;
    }
  }

  async function changePassword() {
    if (!session || passwordSaving) return;

    const password = passwordDraft.password;
    const confirmPassword = passwordDraft.confirmPassword;

    if ([...password].length < 15) {
      showNotice('Password must be at least 15 characters');
      return;
    }

    if (password !== confirmPassword) {
      showNotice('Passwords do not match');
      return;
    }

    passwordSaving = true;
    try {
      const { error } = await updatePassword(password, passwordDraft.nonce.trim());
      if (error?.code === 'reauthentication_needed' || error?.code === 'reauthentication_not_valid') {
        showNotice('Request a verification code and enter it to change your password.');
        return;
      }
      if (error) throw error;
      passwordSheetOpen = false;
      passwordDraft = { password: '', confirmPassword: '', nonce: '' };
      showNotice('Password updated');
    } catch (passwordError) {
      showNotice(userFacingError(passwordError, 'Could not update your password.'));
    } finally {
      passwordSaving = false;
    }
  }

  async function saveAccountSettings() {
    if (accountSaving || !session) return;
    accountSaving = true;
    try {
      const phone = accountPhone.trim();
      const error = await saveAccountProfile(session.id, { phone });
      if (error) throw error;

      userProfile = { ...userProfile, phone };
      profileSheet = null;
      showNotice('Account saved');
    } catch (saveError) {
      showNotice(userFacingError(saveError, 'Could not save that change.'));
    } finally {
      accountSaving = false;
    }
  }

</script>

{#snippet gameActions()}
  <div class="workspace-actions" role="group" aria-label="Game actions">
    {#if hasActiveChats}<button type="button" class="workspace-chat" aria-label="Open game chats" onclick={chat.open}><Icon name="message" size={20}/></button>{/if}
    <button type="button" class="workspace-create" data-tour="create-game" aria-label="Create event" onclick={() => startCreate()}><Icon name="plus" size={22} stroke={3}/></button>
  </div>
{/snippet}
<div class="app-shell" hidden={walkthroughOpen} inert={walkthroughOpen}>
  <div data-workspace-background>
  <div class="workspace-content" bind:this={workspaceContent}>
  {#if !hasSelectedEvent && active !== 'home'}
    <div class="section-game-actions">{@render gameActions()}</div>
  {/if}
  {#if selectedEvent}
    <EventDetails
      {closeEvent} {selectedEvent} {avatarColorForId} {openPlayerProfile} {isEventHostById}
      {openSelectedEventRating} {eventStartTimestamp} {eventAction} {startEdit} {finishSelectedEvent}
      {cancelSelectedEvent} {openPendingRequestProfile} {acceptRequest} {rejectRequest} {leaveSelectedEvent}
      {joinSelectedEvent}
    />
  {:else if active === 'home'}
    <EventDiscovery
      {discoveryFilters} {openNotifications} {unreadNotifications} {avatarColorForId} {session} {userProfile}
      {navigate} {sports} {esportsGames} {focusFormControl} {skillLevels} {eventsLoadError}
      {eventsLoading} {refreshEvents} {eventList} {openEvent} {openPlayerProfile}
      {applyDiscoveryFilters} {loadMoreEvents} {loadingMoreEvents} hasMoreEvents={Boolean(discoveryCursor)}
      headerActions={gameActions} createGame={() => startCreate()}>
      {#snippet firstRun()}
        {#if showTourOffer}
          <section class="first-run" aria-label="New to Huddl?">
            <strong>Welcome to Huddl</strong>
            <div>
              <button type="button" onclick={walkthrough.replay}>Take the tour</button>
              <button type="button" onclick={async () => { showTourOffer = false; walkthrough.dismissOffer(); await tick(); const heading = document.querySelector('[data-workspace-background] [data-discovery-title]'); if (heading instanceof HTMLElement) heading.focus({ preventScroll: true }); }}>Go to Home</button>
            </div>
          </section>
        {/if}
      {/snippet}
    </EventDiscovery>
  {:else if active === 'friends'}
    <FriendsScreen
      {avatarColorForId} {session} {userProfile} {navigate} bind:search
      {focusFormControl} {friendsLoadError} {friendList} {friendCandidates} {incomingRequests}
      {friendsLoading} {refreshFriends} {filteredIncomingRequests} {openPlayerProfile} {friendAction}
      {acceptFriendRequest} {declineFriendRequest} {searchQuery} {displayedPeople} {sendFriendRequest}
      {playerSearchLoading} {playerSearchError} retryPlayerSearch={() => schedulePlayerSearch(searchQuery)}
      {acceptSearchResult} {filteredFriends} {removeFriend}
    />
  {:else if active === 'stats'}
    <StatsScreen {statsLoadError} {stats} {statsLoading} {refreshStats} findGames={() => navigate('home')} />
  {:else}
    <ProfileScreen
      {avatarColorForId} {session} {userProfile} {openProfileEditor} {openSportsEditor}
      {openEventsSheet} {openAccountSettings} {openNotificationSettings} {openNotifications} {unreadNotifications}
      {eventAction} {logout} openWalkthrough={walkthrough.replay}
    />
  {/if}

  <footer class="site-footer">built and maintained by Sanjay Shashibushan</footer>
  </div>
  <BottomNav {active} onNavigate={navigate}/>
  </div>

  {#if showNotifications}
    <NotificationsSheet
      bind:showNotifications {notificationsLoadError} {notifications} {notificationsLoading} {refreshNotifications}
      {handleNotificationClick} {unreadNotifications} {markAllNotificationsRead}
    />
  {/if}

  <ChatSheet {chat} {chatEvents} {openPlayerProfile} {avatarColorForId} {focusFormControl} />
  <RatingsSheet {ratings} {openPlayerProfile} {avatarColorForId} />

  {#if profileSheet === 'profile'}
    <ProfileEditor bind:profileSheet {profileDraft} {focusFormControl} {profileEditorError} {profileSaving} {saveProfileEditor} />
  {/if}

  {#if profileSheet === 'sports'}
    <SportsEditor
      bind:profileSheet {sports} {sportsDraft} {toggleProfileSport} {skillLevels}
      bind:skillsDraft {sportsEditorError} {sportsSaving} {saveSportsEditor}
    />
  {/if}

  {#if profileSheet === 'events'}
    <MyEventsSheet bind:profileSheet {eventsSegment} {openEventsSheet} {sortedEvents} {openEvent} />
  {/if}

  {#if profileSheet === 'account'}
    <AccountSettings bind:profileSheet {session} bind:accountPhone {focusFormControl} {openPasswordSheet} {accountSaving} {saveAccountSettings} />
  {/if}

  {#if passwordSheetOpen}
    <PasswordSheet {closePasswordSheet} {passwordDraft} {focusFormControl} {passwordSaving} {changePassword} {sendPasswordCode} />
  {/if}

  {#if profileSheet === 'notifications'}
    <NotificationSettings bind:profileSheet bind:settingsDraft {settingsSaving} {saveSettings} />
  {/if}

  {#if selectedPlayerProfile}
    <PlayerProfile {closePlayerProfile} {selectedPlayerProfile} {avatarColorForId} {profileLoadError} {playerProfileLoading} {retrySelectedPlayerProfile} />
  {/if}

  {#if showCreate || showEdit}
    <EventEditor
      bind:showCreate bind:showEdit {focusFormControl} {sports} bind:editEvent bind:newEvent
      {esportsGames} {skillLevels} {eventSaving} {creatingEvent} {saveEdit} {create} editorError={eventEditorError}
      minimumCapacity={showEdit ? Math.max(2, selectedEvent?.members ?? 0) : 2}
      existingCapacity={showEdit ? selectedEvent?.capacity ?? 0 : 0}
    />
  {/if}
  <div role="status" aria-atomic="true">
    {#if notice}<div class="toast" in:fly={{ y: 24, duration: 360, opacity: 0, easing: backOut }} out:fly={{ y: 28, duration: 220, opacity: 0, easing: cubicIn }}>{notice}</div>{/if}
  </div>
</div>
<Walkthrough tour={walkthrough}>
  {#snippet children(step, alternate)}
    <WalkthroughScene {step} {alternate} {eventList} {userEventList} {session} {userProfile}
      {sports} {esportsGames} {skillLevels} {avatarColorForId} {stats} {notifications}
      {friendList} {friendCandidates} {peopleDirectory} />
  {/snippet}
</Walkthrough>

<style>
  .first-run{border:2px solid #171717;border-radius:16px;background:#e9e5ff;margin:0 0 16px;padding:10px 12px}
  .first-run>div{display:flex;flex-wrap:wrap;gap:8px;margin-top:5px}
  .first-run button{min-height:44px;padding-inline:10px;border:1.5px solid #171717;border-radius:12px;background:white;font:800 12px Quicksand,Arial,sans-serif}
  .first-run button:first-child{background:#171717;color:white}
  .section-game-actions{display:flex;justify-content:flex-end;padding:12px 16px 0}
  .workspace-content{height:calc(100dvh - 104px - env(safe-area-inset-bottom));overflow-y:auto;overscroll-behavior:contain;scroll-padding-block:10px 16px}
  .workspace-content :global(.screen){min-height:calc(100dvh - 104px - env(safe-area-inset-bottom));padding-bottom:24px}
  .workspace-content .site-footer{padding:16px}
</style>
