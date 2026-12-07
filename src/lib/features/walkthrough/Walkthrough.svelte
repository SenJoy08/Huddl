<script>
  import { tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade } from 'svelte/transition';
  import { WALKTHROUGH_STEPS } from './walkthrough-steps.js';
  import { placeWalkthrough } from './walkthrough-layout.js';

  /** @type {{tour: ReturnType<typeof import('./walkthrough.svelte.js').createWalkthrough>, children: import('svelte').Snippet<[import('./walkthrough-steps.js').TourStep, boolean]>}} */
  let {tour, children} = $props();
  const reducedMotion = new MediaQuery('prefers-reduced-motion: reduce');
  let step = $derived(WALKTHROUGH_STEPS[tour.state.index]);
  let target = $derived(tour.state.alternate ? step?.action?.alternateTarget ?? step?.target : step?.target);
  let last = $derived(tour.state.index === WALKTHROUGH_STEPS.length - 1);
  /** @type {HTMLDivElement | undefined} */
  let panel = $state();
  /** @type {HTMLHeadingElement | undefined} */
  let heading = $state();
  /** @type {{left:number,top:number,right:number,bottom:number} | null} */
  let spotlight = $state(null);
  /** @type {ReturnType<typeof placeWalkthrough> | null} */
  let placement = $state(null);

  $effect(() => {
    const id = target;
    const activeStep = step;
    const alternate = tour.state.alternate;
    const box = panel;
    if (!activeStep || !box) return;

    let frame = 0;
    let deadline = 0;
    let disposed = false;
    /** @type {Element | null} */
    let anchored = null;
    const resolve = () => id ? document.querySelector(`[data-tour-scene] [data-tour="${id}"]`) : null;

    function position() {
      frame = 0;
      if (disposed || !box) return;
      const element = resolve();
      if (element && anchored !== element) {
        if (anchored) observer.unobserve(anchored);
        anchored = element;
        observer.observe(element);
        element.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'});
      }
      const rect = element?.getBoundingClientRect();
      const visible = rect && rect.bottom > 0 && rect.top < innerHeight && rect.width > 0 && rect.height > 0;
      const spot = visible ? {
        left: Math.max(0, rect.left - 5), right: Math.min(innerWidth, rect.right + 5),
        top: Math.max(0, rect.top - 5), bottom: Math.min(innerHeight, rect.bottom + 5)
      } : null;
      const body = box.querySelector('.guide-body');
      const hiddenContentHeight = body ? body.scrollHeight - body.clientHeight : 0;
      const height = box.offsetHeight + hiddenContentHeight;
      const next = placeWalkthrough(spot, {width: innerWidth, height: innerHeight}, {width: box.offsetWidth, height});
      placement = next;
      spotlight = next.spotlight ? spot : null;
      if (performance.now() < deadline) schedule();
    }

    function schedule() {
      if (!disposed && !frame) frame = requestAnimationFrame(position);
    }

    const observer = new ResizeObserver(schedule);
    const mutation = new MutationObserver(schedule);
    observer.observe(box);
    const scene = document.querySelector('[data-tour-scene]');
    if (scene) mutation.observe(scene, {subtree: true, childList: true});
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    window.visualViewport?.addEventListener('resize', schedule);
    void tick().then(() => {
      if (disposed) return;
      if (!id) window.scrollTo({ top: 0, behavior: 'instant' });
      if (!alternate) heading?.focus({preventScroll: true});
      deadline = performance.now() + 330;
      schedule();
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutation.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      window.visualViewport?.removeEventListener('resize', schedule);
    };
  });

  /** @param {KeyboardEvent} event */
  function handleKeys(event) {
    if (!step || !panel) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      tour.close('skipped');
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      tour.move(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Tab') {
      const controls = [...panel.querySelectorAll('button:not(:disabled)')];
      const next = event.shiftKey ? controls.at(-1) : controls[0];
      const edge = event.shiftKey ? controls[0] : controls.at(-1);
      if (document.activeElement === edge || !controls.includes(/** @type {Element} */ (document.activeElement))) {
        event.preventDefault();
        if (next instanceof HTMLElement) next.focus();
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeys} />

{#if step}
  {@render children(step,tour.state.alternate)}
  <div class="shade" aria-hidden="true" class:solid={!spotlight} transition:fade={{duration: reducedMotion.current ? 0 : 140}}>
    {#if spotlight}
      <div class="spotlight" data-tour-spotlight
        style:left={spotlight.left + 'px'} style:top={spotlight.top + 'px'}
        style:width={spotlight.right - spotlight.left + 'px'}
        style:height={spotlight.bottom - spotlight.top + 'px'}></div>
    {/if}
  </div>
  <div class="guide" class:compact={placement && placement.maxHeight < 260} role="dialog" aria-modal="true" aria-labelledby="guide-title" aria-describedby="guide-description"
    data-tour-step={step.id} bind:this={panel}
    style:left={placement ? placement.x + 'px' : 'max(12px, calc(50% - 180px))'}
    style:top={placement ? placement.y + 'px' : '12px'} style:max-height={placement ? placement.maxHeight + 'px' : 'calc(100dvh - 24px)'}>
    <div class="guide-head">
      <span aria-live="polite">Step {tour.state.index + 1} of {WALKTHROUGH_STEPS.length}</span>
      <button class="skip" type="button" onclick={() => tour.close('skipped')}>Skip<span class="sr-only"> walkthrough</span></button>
    </div>
    <progress aria-label="Walkthrough progress" value={tour.state.index + 1} max={WALKTHROUGH_STEPS.length}></progress>
    <div class="guide-body">
      <h2 id="guide-title" tabindex="-1" bind:this={heading}>{step.title}</h2>
      <p id="guide-description">{step.body}</p>
    </div>
    {#if step.action}
      <button class="explore" type="button" aria-pressed={tour.state.alternate} onclick={tour.explore}>
        {tour.state.alternate ? step.action.alternateLabel : step.action.label}
      </button>
    {/if}
    <div class="guide-controls">
      <button type="button" disabled={tour.state.index === 0} onclick={() => tour.move(-1)}>Back</button>
      {#if last}
        <button class="forward" type="button" onclick={() => tour.close('completed')}>Finish</button>
      {:else}
        <button class="forward" type="button" onclick={() => tour.move(1)}>Next</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .shade{position:fixed;inset:0;z-index:10010;overflow:hidden}
  .solid{background:rgba(23,23,23,.58)}
  .spotlight{position:absolute;border:2px solid #171717;border-radius:19px;box-shadow:0 0 0 200vmax rgba(23,23,23,.58),inset 0 0 0 2px #e9e5ff}
  .guide{position:fixed;z-index:10011;width:min(360px,calc(100vw - 24px));display:flex;flex-direction:column;overflow:hidden;background:#fbfbfb;color:#171717;border:2px solid #171717;border-radius:22px;box-shadow:-4px 5px 0 #a1a2a4;padding:14px 15px;font-family:Quicksand,sans-serif}
  .guide-head,.guide-controls{display:flex;gap:8px;align-items:center;justify-content:space-between}
  .guide-head,.guide-controls,progress,.explore{flex:none}
  .guide-head{font-size:11px;font-weight:800}
  .guide-body{min-height:0;overflow-y:auto;overscroll-behavior:contain}
  .compact{padding-block:9px}
  .compact h2{font-size:19px;margin-top:7px}
  .compact p{font-size:12px;margin-bottom:7px}
  .compact .explore{margin-bottom:6px}
  .compact .skip{min-height:28px}
  .skip{border:0;background:transparent;text-decoration:underline;padding:5px 6px;min-height:34px;font-weight:800}
  progress{appearance:none;width:100%;height:7px;border:1px solid #171717;border-radius:12px;background:#fff;display:block;overflow:hidden}
  progress::-webkit-progress-bar{background:#fff}
  progress::-webkit-progress-value{background:#c4aff4}
  progress::-moz-progress-bar{background:#c4aff4}
  h2{font:900 22px/1.1 Nunito,sans-serif;margin:12px 0 6px;outline:none}
  p{font-size:13px;line-height:1.45;font-weight:700;margin:0 0 12px}
  .guide-controls button,.explore{background:#fff;color:#171717;border:2px solid #171717;border-radius:13px;min-height:44px;padding:6px 13px;font:800 12px Quicksand,sans-serif}
  .guide-controls button:disabled{color:#777;border-color:#aaa}
  .guide-controls .forward{background:#e9e5ff;box-shadow:-3px 3px 0 #a1a2a4}
  .explore{align-self:flex-start;margin-bottom:10px;background:#f6f1ff}
  button:focus-visible{outline:2px solid #171717;outline-offset:2px}
  .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
</style>
