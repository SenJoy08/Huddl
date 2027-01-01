/** @typedef {'home' | 'friends' | 'stats' | 'profile'} TourScreen */
/** @typedef {{ id: string, screen: TourScreen, title: string, target?: string, action?: { label: string, alternateLabel: string, alternateTarget?: string } }} TourStep */

/** @type {readonly TourStep[]} */
export const WALKTHROUGH_STEPS = [
  { id: 'welcome', screen: 'home', title: 'Welcome to Huddl' },
  { id: 'discovery', screen: 'home', target: 'discovery', title: 'Find games for you' },
  { id: 'filters', screen: 'home', target: 'categories', title: 'Search and filter games',
    action: { label: 'Open filters', alternateLabel: 'Close filters', alternateTarget: 'advanced-filters' } },
  { id: 'cards', screen: 'home', target: 'event-card', title: 'Check spots and skill levels' },
  { id: 'access', screen: 'home', target: 'join-game', title: 'Join public games or request access',
    action: { label: 'Show private game', alternateLabel: 'Show public game' } },
  { id: 'create', screen: 'home', target: 'create-game', title: 'Host a game',
    action: { label: 'Preview the form', alternateLabel: 'Close form preview', alternateTarget: 'event-editor' } },
  { id: 'tournaments', screen: 'home', target: 'tournaments', title: 'Run a tournament',
    action: { label: 'Preview a bracket', alternateLabel: 'Close bracket preview', alternateTarget: 'tournament-bracket' } },
  { id: 'events', screen: 'profile', target: 'my-events', title: 'Manage your games',
    action: { label: 'Show hosted games', alternateLabel: 'Show joined games' } },
  { id: 'friends', screen: 'friends', target: 'player-search', title: 'Find players by name or handle' },
  { id: 'stats', screen: 'stats', target: 'stats', title: 'Track games and ratings' },
  { id: 'notifications', screen: 'home', target: 'notifications', title: 'See game and friend updates' },
  { id: 'profile', screen: 'profile', target: 'profile-sports', title: 'Set your sports and skill levels',
    action: { label: 'Show Quick Access', alternateLabel: 'Show sports', alternateTarget: 'profile-quick-access' } },
  { id: 'complete', screen: 'home', title: 'You’re ready to play' }
];
