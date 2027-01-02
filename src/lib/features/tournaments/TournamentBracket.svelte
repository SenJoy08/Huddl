<script>
  import { tick } from 'svelte';
  /** @typedef {import('./bracket.js').Match} Match */
  /** @typedef {import('./bracket.js').Tournament} Tournament */
  /** @type {{tournament:Tournament, viewerId?:string, canRecord?:boolean, busy?:boolean, record?:(match:Match, winner:string, score:string)=>Promise<boolean>}} */
  let { tournament, viewerId, canRecord = false, busy = false, record } = $props();
  const fieldId = $props.id();
  let editing = $state('');
  let winner = $state('');
  let score = $state('');
  /** @type {Match|null} */
  let expected = $state.raw(null);
  const names = $derived(new Map(tournament.players.map(player => [player.id, player.name])));
  const rounds = $derived([...new Set(tournament.matches.map(match => match.round))]);
  const next = $derived(viewerId ? tournament.matches.find(match => !match.winner &&
    (match.a === viewerId || match.b === viewerId)) : undefined);
  const final = $derived(tournament.matches.at(-1));
  const label = (/** @type {string|null} */ id) => id === viewerId ? 'You' : id ? names.get(id) ?? 'Former player' : 'Awaiting winner';

  /** @param {Match} match */
  async function edit(match) {
    editing = match.round + '-' + match.slot;
    winner = match.winner ?? '';
    score = match.score ?? '';
    expected = match;
    await tick();
    document.getElementById(fieldId + '-winner')?.focus();
  }

  async function closeEditor() {
    const key = editing;
    editing = '';
    await tick();
    document.getElementById(fieldId + '-match-' + key)?.focus({ preventScroll: true });
  }

  /** @param {SubmitEvent} event */
  async function submit(event) {
    event.preventDefault();
    if (expected && winner && await record?.(expected, winner, score)) await closeEditor();
  }
</script>

<div class="bracket" data-tour="tournament-bracket">
  {#if tournament.state === 'cancelled'}<p class="featured">Tournament cancelled</p>
  {:else if tournament.state === 'completed' && final?.winner}
    <p class="featured"><strong>Champion</strong><span>{label(final.winner)}</span></p>
  {:else if next}
    <p class="featured"><strong>Your next match</strong><span>{label(next.a)} vs {label(next.b)}</span></p>
  {/if}
  {#each rounds as round (round)}
    <section class="round">
      <h2>{round === rounds.length - 1 ? 'Final' : round === rounds.length - 2 ? 'Semifinals' : round === rounds.length - 3 ? 'Quarterfinals' : 'Round ' + (round + 1)}</h2>
      {#each tournament.matches.filter(match => match.round === round) as match (match.slot)}
        {@const key = match.round + '-' + match.slot}
        {@const nextHasResult = tournament.matches.some(item => item.round === round + 1 && item.slot === Math.floor(match.slot / 2) && item.winner)}
        <div class="match">
          {#each [match.a, match.b] as id, side}
            <div class="entrant">
              <span>{match.bye && side === 1 ? 'Bye' : label(id)}</span>
              {#if id && match.winner === id}<strong>Won</strong>{/if}
            </div>
          {/each}
          {#if match.score}<span class="score">{match.score}</span>{/if}
          {#if canRecord && match.a && match.b && !nextHasResult}
            {#if editing === key}
              <form onsubmit={submit}>
                <label for={fieldId + '-winner'}>Winner</label>
                <select id={fieldId + '-winner'} bind:value={winner} required>
                  <option value="">Choose winner</option>
                  <option value={match.a}>{label(match.a)}</option>
                  <option value={match.b}>{label(match.b)}</option>
                </select>
                <label for={fieldId + '-score'}>Score (optional)</label>
                <input id={fieldId + '-score'} bind:value={score} maxlength="80" placeholder="e.g. 6–4, 6–3" />
                <div class="actions">
                  <button type="button" disabled={busy} onclick={closeEditor}>Cancel</button>
                  <button type="submit" disabled={busy || !winner}>Save result</button>
                </div>
              </form>
            {:else}
              <button id={fieldId + '-match-' + key} type="button" disabled={busy} onclick={() => edit(match)}>{match.winner ? 'Edit result' : 'Record result'}</button>
            {/if}
          {/if}
        </div>
      {/each}
    </section>
  {/each}
</div>

<style>
  .bracket,.round,form,label{display:grid;gap:8px}
  .bracket{gap:15px}
  h2{margin:0;font:900 16px Nunito,Arial,sans-serif}
  .featured,.match{background:#fff;border:2px solid #171717;border-radius:15px;padding:9px 11px;box-shadow:-3px 4px #d7d5da}
  .featured{display:grid;gap:3px;background:#e9e5ff;margin:0;overflow-wrap:anywhere}
  .entrant,.actions{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .entrant{min-height:29px;overflow-wrap:anywhere}
  .entrant+.entrant{border-top:1px solid #ddd}
  strong{color:#20533b}.featured strong{color:#171717}
  .score{font-size:12px;color:#595561}
  form{margin-top:7px}
  label{gap:4px;font-weight:800}
  button,input,select{min-height:44px;max-width:100%;border:1.5px solid #171717;border-radius:11px;padding:6px 9px;background:#fff;color:#171717;font:800 13px Nunito,Arial,sans-serif}
  button{background:#e9e5ff;cursor:pointer}
  button:disabled{opacity:.55;cursor:default}
  .match>button{width:100%;margin-top:6px}
</style>
