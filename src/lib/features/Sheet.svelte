<script>
  import { fade, fly } from 'svelte/transition';
  import { tick } from 'svelte';

  /** @type {{ label: string, className?: string, closeLabel: string, disabled?: boolean, onClose: () => void, children: import('svelte').Snippet, footer?:import('svelte').Snippet }} */
  let { label, className = '', closeLabel, disabled = false, onClose, children, footer } = $props();

  /** @param {HTMLElement} node */
  function manageFocus(node) {
    if (node.closest('[inert]')) return;
    const previousFocus = document.activeElement;
    const shell = node.closest('.app-shell');
    const background = shell?.querySelector('[data-workspace-background]');
    const viewport = footer ? window.visualViewport : null;
    const scrim = node.parentElement;
    function fitViewport() {
      if (!viewport || !scrim) return;
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      scrim.style.setProperty('--sheet-keyboard-offset', bottom + 'px');
      scrim.style.setProperty('--sheet-viewport-height', viewport.height + 'px');
    }
    if (viewport) {
      fitViewport();
      viewport.addEventListener('resize', fitViewport);
      viewport.addEventListener('scroll', fitViewport);
    }
    const isTopSheet = () => (
      [...document.querySelectorAll('[data-live-sheet]')].filter(sheet => !sheet.closest('[inert], [hidden]')).at(-1) === node
    );
    void tick().then(() => {
      if (node.isConnected && isTopSheet()) {
        node.focus({ preventScroll: true });
        if (background instanceof HTMLElement) background.inert = true;
      }
    });

    /** @param {KeyboardEvent} event */
    function handleKey(event) {
      if (!isTopSheet()) return;
      if (event.key === 'Escape' && !disabled) {
        event.preventDefault();
        onClose();
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      }
      if (event.key !== 'Tab') return;
      const controls = [...node.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex="0"]')]
        .filter(control => control instanceof HTMLElement && control.tabIndex >= 0
          && !control.matches(':disabled') && control.getClientRects().length > 0);
      const active = document.activeElement;
      const boundary = event.shiftKey ? controls[0] : controls.at(-1);
      if (node.contains(active) && active !== node && active !== boundary) return;
      event.preventDefault();
      const next = event.shiftKey ? controls.at(-1) : controls[0];
      if (next instanceof HTMLElement) next.focus();
      else node.focus();
    }

    window.addEventListener('keydown', handleKey);
    return {
      destroy() {
        window.removeEventListener('keydown', handleKey);
        viewport?.removeEventListener('resize', fitViewport);
        viewport?.removeEventListener('scroll', fitViewport);
        const otherSheet = [...(shell?.querySelectorAll('[data-live-sheet]') ?? [])].some(sheet => sheet !== node);
        if (!otherSheet && background instanceof HTMLElement) background.inert = false;
        const focusFellBack = document.activeElement === document.body || node.contains(document.activeElement);
        if (focusFellBack && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      }
    };
  }
</script>

<div class="scrim" class:with-viewport-footer={footer} transition:fade|global={{ duration: 190 }}>
  <button class="scrim-backdrop" type="button" tabindex="-1" aria-label={closeLabel} {disabled} onclick={onClose}></button>
  <div class={['sheet', className]} class:with-footer={footer} role="dialog" aria-modal="true" aria-label={label} tabindex="-1"
    data-live-sheet use:manageFocus transition:fly|global={{ y: 34, duration: 260, opacity: 0.98 }}>
    {#if footer}
      <div class="sheet-content">{@render children()}</div>
      <div class="sheet-footer">{@render footer()}</div>
    {:else}
      {@render children()}
    {/if}
  </div>
</div>

<style>
  .scrim.with-viewport-footer{padding-bottom:var(--sheet-keyboard-offset,0px)}
  .sheet.with-footer{display:flex;flex-direction:column;padding:0;overflow:hidden;max-height:min(92dvh, calc(var(--sheet-viewport-height,100dvh) - 12px))}
  .sheet-content{min-height:0;overflow-y:auto;overscroll-behavior:contain;scroll-padding-block:16px;padding:18px 16px}
  .sheet-footer{flex:none;padding:12px 16px max(14px,env(safe-area-inset-bottom));border-top:1px solid #d2cfd6;background:#fbfbfb}
</style>
