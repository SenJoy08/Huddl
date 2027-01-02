<script>
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import { getSession } from '#lib/auth/session.js';
  import { loadHostedTournaments, loadHostedTournament, recordHostedResult, setHostPlaying, startHostedTournament } from '#lib/data/tournaments.js';
  import { createLocalTournament, MAX_ENTRANTS, MIN_ENTRANTS, setBracketResult } from '#lib/features/tournaments/bracket.js';
  import TournamentBracket from '#lib/features/tournaments/TournamentBracket.svelte';
  import { loadLocalTournaments, saveLocalTournament } from '#lib/features/tournaments/local.js';

  /** @type {import('#lib/features/tournaments/bracket.js').LocalTournament[]} */
  let local = $state.raw([]);
  /** @type {import('#lib/data/tournaments.js').HostedTournamentSummary[]} */
  let hosted = $state.raw([]);
  /** @type {import('#lib/data/tournaments.js').HostedTournament|null} */
  let shared = $state.raw(null);
  /** @type {'Players'|'Teams'} */
  let entrantType = $state('Players');
  let names = $state(['', '', '', '']);
  let creating = $state(false);
  let selected = $state('');
  let localTournament = $derived(local.find(item => item.id === selected));
  let eventId = $derived(page.url.searchParams.get('event') ?? '');
  let userId = $state('');
  let loadingUser = $state(true);
  let deviceReady = $state(false);
  let loadingBracket = $state(false);
  let busy = $state(false);
  let error = $state('');
  let resultStatus = $state('');
  let online = $state(true);
  let attempted = $state(false);
  let storageNotice = $state('');
  let version = 0;

  onMount(() => {
    try { local = loadLocalTournaments(); } catch { storageNotice = 'This browser could not load your saved brackets.'; }
    deviceReady = true;
    online = navigator.onLine;
    void (async () => {
      try {
        userId = (await getSession())?.user.id ?? '';
      } catch { error = 'Could not load your hosted tournaments.'; }
      finally { loadingUser = false; }
    })();
  });

  $effect(() => {
    if (loadingUser || eventId || !userId || !online) return;
    error = '';
    let active = true;
    void loadHostedTournaments().then(items => { if (active) hosted = items; }, () => {
      if (active) error = 'Could not load your hosted tournaments.';
    });
    return () => { active = false; };
  });

  /** @param {string} id @param {boolean} silent */
  async function refresh(id, silent) {
    const request = ++version;
    if (!silent) loadingBracket = true;
    try {
      const data = await loadHostedTournament(id);
      if (request !== version) return;
      shared = data;
      if (!data) error = 'This bracket is available to confirmed players and the host.';
    } catch {
      if (request === version && !silent) error = 'Could not load this bracket. Try again.';
    } finally {
      if (request === version) loadingBracket = false;
    }
  }

  $effect(() => {
    const id = eventId;
    if (loadingUser || !id || !userId || !online) return;
    error = '';
    shared = null;
    void refresh(id, false);
    const timer = window.setInterval(() => {
      if (navigator.onLine && !busy && !loadingBracket && shared?.id === id && document.visibilityState === 'visible') void refresh(id, true);
    }, 5000);
    return () => {
      version++;
      window.clearInterval(timer);
    };
  });

  /** @param {number} delta */
  function resizeNames(delta) {
    if (delta > 0 && names.length < MAX_ENTRANTS) names = [...names, ''];
    if (delta < 0 && names.length > MIN_ENTRANTS) names = names.slice(0, -1);
  }

  /** @param {import('#lib/features/tournaments/bracket.js').LocalTournament} tournament */
  function save(tournament) {
    try {
      local = saveLocalTournament(tournament);
    } catch {
      local = [tournament, ...local.filter(item => item.id !== tournament.id)];
      storageNotice = 'This browser could not save the bracket. Keep this page open to keep your progress.';
    }
  }

  /** @param {SubmitEvent} event */
  async function generate(event) {
    event.preventDefault();
    error = '';
    attempted = true;
    const incomplete = names.findIndex(name => !name.trim());
    if (incomplete !== -1) {
      await tick();
      document.getElementById('entrant-' + incomplete)?.focus();
      return;
    }
    try {
      const tournament = createLocalTournament(names, entrantType);
      save(tournament);
      selected = tournament.id;
      creating = false;
      await tick();
      document.getElementById('tournament-heading')?.focus({ preventScroll: true });
    } catch (issue) {
      error = issue instanceof Error ? issue.message : 'Could not generate a bracket.';
    }
  }

  /** @param {import('#lib/features/tournaments/bracket.js').Match} match @param {string} winner @param {string} score */
  async function recordLocal(match, winner, score) {
    if (!localTournament) return false;
    error = '';
    resultStatus = '';
    try {
      let latest = localTournament;
      try { latest = loadLocalTournaments().find(item => item.id === selected) ?? latest; } catch { /* Keep the in-memory bracket usable. */ }
      const current = latest.matches.find(item => item.round === match.round && item.slot === match.slot);
      if (current?.winner !== match.winner || current?.score !== match.score) {
        local = local.map(item => item.id === latest.id ? latest : item);
        throw new Error('The result changed in another tab. Reopen it to edit.');
      }
      const matches = setBracketResult(latest.matches, match.round, match.slot, winner, score);
      save({...latest, matches, state: matches.at(-1)?.winner ? 'completed' : 'in_progress'});
      resultStatus = matches.at(-1)?.winner ? 'Tournament complete. Result saved.' : 'Result saved. Winner advanced.';
      return true;
    } catch (issue) {
      error = issue instanceof Error ? issue.message : 'Could not save the result.';
      return false;
    }
  }

  /** @param {()=>Promise<void>} action */
  async function mutate(action) {
    if (busy || !shared) return false;
    const id = shared.id;
    version++;
    busy = true;
    error = '';
    resultStatus = '';
    try {
      await action();
      await refresh(id, false);
      resultStatus = 'Tournament updated.';
      return true;
    } catch (issue) {
      error = issue && typeof issue === 'object' && 'message' in issue ? String(issue.message) : 'Could not save the tournament.';
      return false;
    } finally { busy = false; }
  }

  function beginLocal() {
    error = '';
    resultStatus = '';
    names = ['', '', '', ''];
    attempted = false;
    creating = true;
  }

  /** @param {string} state */
  function status(state) {
    return state === 'registration' ? 'Waiting for the draw' : state === 'completed' ? 'Completed' :
      state === 'cancelled' ? 'Cancelled' : 'In progress';
  }
</script>

<svelte:window ononline={() => online = true} onoffline={() => online = false} />
<svelte:head><title>Tournaments · Huddl</title></svelte:head>

<main>
  <header>
    {#if creating || localTournament}<button class="back" type="button" aria-label="Back to tournaments" onclick={() => { creating = false; selected = ''; error = ''; resultStatus = ''; }}>‹</button>
    {:else}<a class="back" href={eventId ? '/tournaments' : '/'} aria-label={eventId ? 'Back to tournaments' : 'Back to Huddl'}>‹</a>{/if}
    <span>HUDDL</span>
  </header>

  {#if !online}<p class="badge" role="status">{eventId ? 'You’re offline. Reconnect to update hosted brackets.' : 'You’re offline. Brackets saved on this device still work.'}</p>{/if}

  {#if eventId}
    <h1>{shared?.title ?? 'Tournament'}</h1>
    {#if !shared}
      {#if loadingUser || loadingBracket}<p role="status">Loading bracket…</p>
      {:else if !userId}<a class="button" href="/login">Log in to view your tournament</a>
      {:else}<button type="button" disabled={!online} onclick={() => { error = ''; void refresh(eventId, false); }}>Retry</button>{/if}
    {:else}
      <p class="badge">{status(shared.state)}</p>
      {#if shared.state === 'registration'}
        <section class="card">
          <h2>Confirmed players</h2>
          {#if shared.players.length}
            <ul>{#each shared.players as player (player.id)}<li>{player.name}</li>{/each}</ul>
          {:else}<p>No confirmed players yet.</p>{/if}
          {#if shared.is_host}
            <button type="button" role="switch" aria-checked={shared.host_plays} disabled={busy || !online}
              onclick={() => mutate(() => setHostPlaying(eventId, !shared?.host_plays))}>I’m playing</button>
            <p>Starting the draw closes registration.</p>
            <button class="primary" type="button" disabled={busy || !online || shared.players.length < 2}
              onclick={() => mutate(() => startHostedTournament(eventId))}>Start tournament</button>
          {:else}<p>Matchups appear when the host starts the tournament.</p>{/if}
        </section>
      {:else}
        {#key shared.id}
          <TournamentBracket tournament={shared} viewerId={userId} canRecord={online && shared.is_host && shared.state !== 'cancelled'} {busy}
            record={(match, winner, score) => mutate(() => recordHostedResult(eventId, match, winner, score))} />
        {/key}
      {/if}
    {/if}
  {:else if creating}
    <h1>Create a bracket</h1>
    <form class="card" onsubmit={generate} novalidate>
      <div class="two">
        <label>Entrant type<select bind:value={entrantType}><option>Players</option><option>Teams</option></select></label>
        <div class="field"><span>{entrantType}</span><div class="counter">
          <button type="button" aria-label="Remove entrant" disabled={names.length <= MIN_ENTRANTS} onclick={() => resizeNames(-1)}>−</button>
          <output aria-live="polite">{names.length}</output>
          <button type="button" aria-label="Add entrant" disabled={names.length >= MAX_ENTRANTS} onclick={() => resizeNames(1)}>+</button>
        </div></div>
      </div>
      {#each names as _, index (index)}
        <label for={'entrant-' + index}>{entrantType === 'Teams' ? 'Team' : 'Player'} {index + 1}</label>
        <input id={'entrant-' + index} bind:value={names[index]} required maxlength="60" autocomplete="off"
          aria-invalid={attempted && !names[index].trim()} aria-describedby={attempted && !names[index].trim() ? 'entrant-error-' + index : undefined} />
        {#if attempted && !names[index].trim()}<p class="error" id={'entrant-error-' + index}>Enter a name.</p>{/if}
      {/each}
      <p>Single elimination. Matchups are shuffled once.</p>
      <button class="primary" type="submit">Generate bracket</button>
    </form>
  {:else if localTournament}
    <h1 id="tournament-heading" tabindex="-1">{localTournament.title}</h1>
    <p class="badge">On this device</p>
    {#key localTournament.id}<TournamentBracket tournament={localTournament} canRecord record={recordLocal} />{/key}
  {:else}
    <h1>Tournaments</h1>
    <div class="two">
      <button class="primary" type="button" disabled={!deviceReady} onclick={beginLocal}>Create a local bracket</button>
      {#if !online || loadingUser}<button type="button" disabled>Host on Huddl</button>
      {:else}<a class="button" href={userId ? '/?create=tournament' : '/login'}>Host on Huddl</a>{/if}
    </div>
    {#if !local.length && !hosted.length}
      <p>Local brackets save in this browser. Hosted brackets are shared with confirmed players on Huddl.</p>
    {/if}
    {#if loadingUser}<p role="status">Loading your tournaments…</p>{/if}
    {#if hosted.length}
      <h2>Hosted and joined</h2>
      {#each hosted as tournament (tournament.event_id)}
        <a class="card entry" href={'/tournaments?event=' + tournament.event_id}>
          <strong>{tournament.title}</strong><span>{tournament.is_host ? 'Host' : 'Joined'} · {status(tournament.state)}</span>
        </a>
      {/each}
    {/if}
    {#if local.length}
      <h2>On this device</h2>
      {#each local as tournament (tournament.id)}
        <button class="card entry" type="button" onclick={() => { selected = tournament.id; error = ''; }}>
          <strong>{tournament.title}</strong><span>{tournament.players.length} {tournament.entrantType.toLowerCase()} · {status(tournament.state)}</span>
        </button>
      {/each}
    {/if}
  {/if}
  <div class="saved-status" role="status">{resultStatus}</div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if storageNotice}<p role="status">{storageNotice}</p>{/if}
</main>

<style>
  :global(body){margin:0}
  main{width:min(100%,430px);margin:auto;min-height:100vh;padding:18px 16px 34px;background:#fbfbfb;color:#171717;font:750 14px/1.4 Nunito,Arial,sans-serif;display:flex;flex-direction:column;gap:13px}
  header{display:flex;justify-content:space-between;align-items:center;font:900 12px Quicksand,Arial,sans-serif;letter-spacing:.09em}
  h1,h2,p{margin:0}
  h1{font:900 32px/1.05 Nunito,Arial,sans-serif;overflow-wrap:anywhere}
  h2{font:900 17px Nunito,Arial,sans-serif}
  p,.entry span{color:#595561}
  .error{color:#9e302f}
  .saved-status:empty{position:absolute}
  input[aria-invalid="true"]{border-color:#9e302f}
  .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
  .card{display:grid;gap:8px;padding:12px;border:2px solid #171717;border-radius:16px;background:white;box-shadow:-3px 4px #d7d5da}
  label,.field{display:grid;gap:4px;min-width:0;font-weight:850}
  input,select,button,.button,.back{min-height:44px;min-width:0;border:2px solid #171717;border-radius:13px;padding:6px 9px;color:#171717;background:white;font:800 13px Nunito,Arial,sans-serif}
  .button,.back{display:grid;place-items:center;text-align:center;text-decoration:none}
  .back{width:44px;padding:0;font-size:26px;background:#e9e5ff}
  button,.button{cursor:pointer}.primary{background:#171717;color:white}.primary:disabled,button:disabled{opacity:.55;cursor:default}
  .entry{color:#171717;text-align:left;text-decoration:none;overflow-wrap:anywhere}
  .badge{align-self:flex-start;border:1px solid #171717;border-radius:999px;padding:4px 8px;background:#e9e5ff;color:#171717}
  .counter{display:flex;align-items:center;justify-content:space-between;gap:3px}
  .counter button{min-width:44px;padding-inline:4px}
  ul{margin:0;padding-left:22px;overflow-wrap:anywhere}
  :global(:focus-visible){outline:3px solid #6b64ac;outline-offset:2px}
</style>
