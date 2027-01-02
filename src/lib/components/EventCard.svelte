<script>
  import Icon from './Icon.svelte';
  export let event;
  export let onOpen = () => {};
  export let onHostClick = () => {};
  let titleExpanded = false;
  let titleOverflows = false;

  /** @param {HTMLElement} node */
  function observeTitle(node) {
    function measure() {
      const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight);
      titleOverflows = node.getBoundingClientRect().height > lineHeight * 2 + 1;
      if (!titleOverflows) titleExpanded = false;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return { destroy: () => observer.disconnect() };
  }

  $: progress = event.capacity ? Math.round((event.members / event.capacity) * 100) : 0;
</script>

<article class="card {event.color}" data-tour="event-card">
  <button class="card-main" type="button" onclick={onOpen} aria-label={`Open ${event.title}`}>
    {#if event.visibility !== 'Private' || event.isMember}
      <div class="topline"><span>{event.sport}</span><span>{event.tournament?.state === 'in_progress' ? 'In progress' : event.status === 'full' ? 'FULL' : event.tournament ? 'Tournament' : event.skill}</span></div>
    {/if}
    <div class="title-wrap">
      <h3 class:expanded={titleExpanded}>{event.title}</h3>
      <span class="title-probe" aria-hidden="true" use:observeTitle>{event.title}</span>
    </div>
    <div class="meta"><span><Icon name="calendar" size={15} />{event.date}</span>{#if event.visibility !== 'Private' || event.isMember}<span><Icon name="map" size={15} />{event.location}</span>{/if}</div>
    {#if event.visibility !== 'Private' || event.isMember}
    <div class="progress-wrap">
      <div class="progress"><span style={`width:${progress}%`}></span></div>
      <strong>{event.members}/{event.capacity}</strong>
    </div>
    {/if}
  </button>
  {#if titleOverflows}
    <button type="button" class="title-toggle" aria-expanded={titleExpanded}
      onclick={() => { titleExpanded = !titleExpanded; }}>
      {titleExpanded ? 'Less' : 'More'}
    </button>
  {/if}
  <div class="footer">
    {#if event.visibility === 'Private' && !event.isMember}
      <span>Hosted by Private host</span>
    {:else}
      <span>Hosted by <button type="button" class="host-link" onclick={(clickEvent) => { clickEvent.stopPropagation(); onHostClick(); }}>{event.host}</button></span>
    {/if}
    <span class="arrow"><Icon name="chevron" size={17} /></span>
  </div>
</article>

<style>
  .card .host-link{min-height:44px}
  .card{width:100%;text-align:left;border:2px solid #171717;border-radius:24px;padding:17px;background:#fff;box-shadow:-6px 7px 0 #a1a2a4;display:block;color:#171717;transition:transform .15s;overflow:hidden}.card:active{transform:translate(-2px,2px);box-shadow:-4px 5px 0 #a1a2a4}.card.blue{background:#eef6ff}.card.peach{background:#fff0e7}.card.lavender{background:#f2efff}.card.mint{background:#e9f8f0}
  .card{background:var(--sport-pastel,#fff)}.card.esports{background:#f8dfe3}
  .card.esports .topline span:first-child{background:#f8dfe3;color:#a94d55}
  .card.esports .progress span{background:#df8f99}
  .card-main{width:100%;border:0;background:transparent;padding:0;text-align:left;color:inherit;display:block}.card-main:active{transform:translate(-2px,2px)}
  .topline,.footer,.meta,.meta span{display:flex;align-items:center}.topline{justify-content:space-between;font:700 11px Quicksand,sans-serif;text-transform:uppercase;letter-spacing:.02em}.topline span:first-child{background:#fff;border:1.5px solid #171717;border-radius:999px;padding:5px 9px}.topline span:last-child{color:#6f6f6f}
  .title-wrap{position:relative;min-width:0;margin:14px 0 13px}
  h3,.title-probe{font:900 22px/1.05 Nunito,sans-serif;margin:0;letter-spacing:-.02em;min-width:0;overflow-wrap:anywhere;word-break:break-word}
  h3{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
h3.expanded{display:block;-webkit-line-clamp:unset;line-clamp:unset;overflow:visible}
  .title-probe{position:absolute;top:0;left:0;width:100%;display:block;visibility:hidden;pointer-events:none}
  .title-toggle{display:block;margin:8px 0 0 auto;border:0;background:transparent;padding:5px 0;color:#555;font:800 11px Quicksand,sans-serif;text-decoration:underline;cursor:pointer}
  .meta{gap:14px;color:#5f5f5f;flex-wrap:wrap}.meta span{gap:5px;font:700 12px Quicksand,sans-serif;word-spacing:.02em;letter-spacing:.005em}.progress-wrap{display:flex;align-items:center;gap:9px;margin-top:16px}.progress{height:8px;background:#fff;border:1.5px solid #171717;border-radius:999px;overflow:hidden;flex:1}.progress span{display:block;height:100%;background:var(--sport-accent,#7e9fe7);border-radius:999px}.progress-wrap strong{font:900 11px Quicksand,sans-serif}.footer{justify-content:space-between;margin-top:13px;padding-top:11px;border-top:1.5px solid rgba(23,23,23,.14);font:700 11px Quicksand,sans-serif;color:#656565;letter-spacing:.005em;word-spacing:.02em}.host-link{border:0;background:transparent;padding:0;color:inherit;font:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px}.host-link:active{opacity:.6}.arrow{display:grid;place-items:center;width:28px;height:28px;border:1.5px solid #171717;border-radius:50%;background:#fff;color:#171717}
</style>
