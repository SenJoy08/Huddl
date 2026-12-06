<script>
  import { colorForSport } from '#lib/data/sport-colors.js';
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  /** @type {{ selectedPlayerProfile: {stats?: import('#lib/data/stats.js').HuddlStats | null, [key: string]: any}, [key: string]: any }} */
  let {
    closePlayerProfile,
    selectedPlayerProfile,
    avatarColorForId,
    profileLoadError,
    playerProfileLoading,
    retrySelectedPlayerProfile
  } = $props();
</script>

<Sheet label={`${selectedPlayerProfile.name} profile`} closeLabel="Close player profile" onClose={closePlayerProfile} className="player-profile-sheet">
  <div class="sheet-head"><div><p class="eyebrow">PLAYER PROFILE</p><h2>{selectedPlayerProfile.name}</h2></div><button class="round" aria-label="Close" onclick={closePlayerProfile}><Icon name="close" size={20}/></button></div>
  <div class="player-profile-hero">
    <span class="profile-avatar {avatarColorForId(selectedPlayerProfile.id)}">{selectedPlayerProfile.name?.[0]?.toUpperCase() ?? 'P'}</span>
    <strong>{selectedPlayerProfile.handle}</strong>
    <p>{selectedPlayerProfile.bio}</p>
    {#if selectedPlayerProfile.phone}
      <span class="profile-status">{selectedPlayerProfile.phone}</span>
    {/if}
    {#if selectedPlayerProfile.relation === 'friend'}<span class="profile-status">Friends · {selectedPlayerProfile.status ?? 'connected'}</span>{/if}
  </div>
  {#if profileLoadError}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load this profile</strong>
      <span>{profileLoadError}</span>
      <button type="button" class="tiny" disabled={playerProfileLoading} onclick={retrySelectedPlayerProfile}>{playerProfileLoading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if playerProfileLoading}
    <div class="state-message load-state"><strong>Loading profile…</strong><span>Getting stats and sports.</span></div>
  {:else if selectedPlayerProfile.stats}
    {@const playerStats = selectedPlayerProfile.stats}
    <div class="stat-grid profile-stat-grid">
      <div><strong>{playerStats.games}</strong><span>Games</span></div>
      <div><strong>{playerStats.hosted}</strong><span>Hosted</span></div>
      <div><strong>{playerStats.rating === null ? '—' : playerStats.rating.toFixed(1)}</strong><span>Rating</span></div>
      <div><strong>{playerStats.attendance === null ? '—' : `${playerStats.attendance}%`}</strong><span>Attendance</span></div>
    </div>
    <section class="panel"><div class="panel-head"><h2>Sports</h2></div>{#if selectedPlayerProfile.sports.length === 0}<div class="state-message">No sports added.</div>{:else}<div class="profile-sport-list">{#each selectedPlayerProfile.sports as sport, index}<div><strong class="sport-label {colorForSport(sport)}">{sport}</strong><span>{selectedPlayerProfile.skills[index] ?? 'Intermediate'}</span></div>{/each}</div>{/if}</section>
    <section class="panel"><div class="panel-head"><h2>Games by sport</h2></div>{#if playerStats.sports.length === 0}<div class="state-message">No completed games yet.</div>{:else}{@const maxPlayerSportGames = Math.max(...playerStats.sports.map((sport) => sport.games), 1)}{#each playerStats.sports as sport}<div class="bar-row"><div><span>{sport.name}</span><strong>{sport.games}</strong></div><div class="bar"><span style={`width:${Math.round((sport.games / maxPlayerSportGames) * 100)}%`}></span></div></div>{/each}{/if}</section>
  {/if}
</Sheet>
