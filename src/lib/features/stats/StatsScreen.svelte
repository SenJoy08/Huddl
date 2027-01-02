<script>
  import Icon from '#lib/components/Icon.svelte';
  import { fade } from 'svelte/transition';

  /** @type {{ stats: import('#lib/data/stats.js').HuddlStats, [key: string]: any }} */
  let {
    statsLoadError,
    stats,
    statsLoading,
    refreshStats,
    findGames = undefined
  } = $props();
</script>

<main class="screen" transition:fade|global={{ duration: 170 }}>
  <header class="page-head" data-tour="stats"><div><p class="eyebrow">YOUR PLAY</p><h1>Stats</h1></div></header>
  {#if statsLoadError && stats.games === 0}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load your stats</strong>
      <span>{statsLoadError}</span>
      <button type="button" class="tiny" disabled={statsLoading} onclick={() => refreshStats()}>{statsLoading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if statsLoading && stats.games === 0}
    <div class="state-message load-state" role="status"><strong>Loading your stats…</strong></div>
  {:else if stats.games === 0}
    <section class="panel stats-empty">
      <h2>No completed games yet</h2>
      <p>Completed games, ratings, and recorded attendance will appear here.</p>
      {#if findGames}<button type="button" class="tiny" onclick={findGames}>Find a game</button>{/if}
    </section>
  {:else}
    <section class="stats-hero">
      <div class="stats-hero-top">
        <div>
          <p class="eyebrow">HUDDL SCORECARD</p>
          <strong class:no-value={stats.rating === null}>{stats.rating === null ? 'No ratings yet' : stats.rating.toFixed(1)}</strong>
          {#if stats.rating !== null}<span>Average rating · {stats.ratingCount} {stats.ratingCount === 1 ? 'rating' : 'ratings'}</span>{/if}
        </div>
        <div class="stats-hero-badge">
          <Icon name="star" size={19}/>
          <span>{stats.games} {stats.games === 1 ? 'game' : 'games'}</span>
        </div>
      </div>
      <div class="stats-hero-meta">
        <div><strong>{stats.hosted}</strong><span>Hosted</span></div>
        <div><strong class:no-value={stats.attendance === null}>{stats.attendance === null ? 'Not recorded' : `${stats.attendance}%`}</strong><span>Attendance</span></div>
      </div>
    </section>
    <section class="panel stats-sport-panel">
      <div class="panel-head"><div><h2>Games by sport / game</h2><span class="panel-subtitle">Your completed play</span></div><strong>{stats.sports.length}</strong></div>
      {#if stats.sports.length === 0}
        <div class="state-message">No completed games yet.</div>
      {:else}
        {@const maxSportGames = Math.max(...stats.sports.map((sport) => sport.games), 1)}
        <div class="stats-bars">
          {#each stats.sports as sport}
            <div class="bar-row">
              <div><span>{sport.name}</span><strong>{sport.games}</strong></div>
              <div class="bar"><span style={`width:${Math.max(8, Math.round((sport.games / maxSportGames) * 100))}%`}></span></div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
    {#if stats.attendance === null && stats.games > 0}
      <p class="sheet-note">Attendance will appear once completed games have recorded attendance.</p>
    {/if}
  {/if}
</main>

<style>
  .stats-empty{display:grid;justify-items:start;gap:8px}
  .stats-empty h2,.stats-empty p{margin:0}
  .stats-empty p{color:#595959}
  .stats-hero strong.no-value{font-size:14px;line-height:1.3}
</style>
