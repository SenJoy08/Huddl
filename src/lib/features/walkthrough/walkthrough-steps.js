/** @typedef {'home' | 'friends' | 'stats' | 'profile'} TourScreen */
/** @typedef {{ id: string, screen: TourScreen, title: string, body: string, target?: string, action?: { label: string, alternateLabel: string, alternateTarget?: string } }} TourStep */

/** @type {readonly TourStep[]} */
export const WALKTHROUGH_STEPS = [
  { id: 'welcome', screen: 'home', title: 'Welcome to Huddl', body: 'Find your next game, meet players, and make time to play. Take a quick look around.' },
  { id: 'discovery', screen: 'home', target: 'discovery', title: 'Find games for you', body: 'Home brings upcoming games together. For you uses your sports and skill levels to help you find a good match.' },
  { id: 'filters', screen: 'home', target: 'categories', title: 'Narrow your search', body: 'Browse Sports or Esports, search by game or venue, or filter by date, open spots and skill.',
    action: { label: 'Open advanced filters', alternateLabel: 'Close advanced filters', alternateTarget: 'advanced-filters' } },
  { id: 'cards', screen: 'home', target: 'event-card', title: 'Read a game card', body: 'Check the sport, start time and skill level. The player count shows how many places are taken.' },
  { id: 'access', screen: 'home', target: 'join-game', title: 'Join public or private games', body: 'Join a public game with room, or request to join a private game. Private details become available when the host accepts.',
    action: { label: 'Show private example', alternateLabel: 'Show public example' } },
  { id: 'create', screen: 'home', target: 'create-game', title: 'Host a game', body: 'The plus button opens the event editor. Pick a sport or esports game, then set the time, place, capacity and visibility.',
    action: { label: 'Preview the form', alternateLabel: 'Close form preview', alternateTarget: 'event-editor' } },
  { id: 'events', screen: 'profile', target: 'my-events', title: 'Manage your games', body: 'Your events lists games you joined or hosted. Hosts manage requests and attendance. Players can use game chat to coordinate.',
    action: { label: 'Show hosted games', alternateLabel: 'Show joined games' } },
  { id: 'friends', screen: 'friends', target: 'player-search', title: 'Find people to play with', body: 'Search for players by name or handle. Send a friend request to stay connected for future games.' },
  { id: 'stats', screen: 'stats', target: 'stats', title: 'See how you play', body: 'Completed games, attendance and player ratings build your record over time. Rate other players after a game.' },
  { id: 'notifications', screen: 'home', target: 'notifications', title: 'Keep up with changes', body: 'The bell collects updates about games, join requests and friend requests.' },
  { id: 'profile', screen: 'profile', target: 'profile-sports', title: 'Make Huddl yours', body: 'Update your sports and skill levels to improve recommendations. Quick Access has your events, account and preferences.',
    action: { label: 'Show Quick Access', alternateLabel: 'Show sports', alternateTarget: 'profile-quick-access' } },
  { id: 'complete', screen: 'home', title: 'You’re ready to play', body: 'Find a game on Home. You can replay this walkthrough from Quick Access on your profile.' }
];
