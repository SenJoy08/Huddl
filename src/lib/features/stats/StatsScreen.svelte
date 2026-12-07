<script>
  import Icon from '#lib/components/Icon.svelte';
  import { fade } from 'svelte/transition';

  /** @type {{ stats: import('#lib/data/stats.js').HuddlStats, [key: string]: any }} */
  let {
    statsLoadError,
    stats,
    statsLoading,
    refreshStats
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
    <div class="state-message load-state"><strong>Loading your stats…</strong><span>Pulling your completed games and ratings.</span></div>
  {:else}
    <section class="stats-hero">
      <div class="stats-hero-top">
        <div>
          <p class="eyebrow">HUDDL SCORECARD</p>
          <strong>{stats.rating === null ? '—' : stats.rating.toFixed(1)}</strong>
          <span>Average rating · {stats.ratingCount} ratings</span>
        </div>
        <div class="stats-hero-badge">
          <Icon name="star" size={19}/>
          <span>{stats.games} {stats.games === 1 ? 'game' : 'games'}</span>
        </div>
      </div>
      <div class="stats-hero-meta">
        <div><strong>{stats.hosted}</strong><span>Hosted</span></div>
        <div><strong>{stats.attendance === null ? '—' : `${stats.attendance}%`}</strong><span>Attendance</span></div>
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
