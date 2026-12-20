<script>
  import { fade, fly } from 'svelte/transition';
  import { tick } from 'svelte';

  /** @type {{ label: string, className?: string, closeLabel: string, disabled?: boolean, onClose: () => void, children: import('svelte').Snippet }} */
  let { label, className = '', closeLabel, disabled = false, onClose, children } = $props();

  /** @param {HTMLElement} node */
  function manageFocus(node) {
    if (node.closest('[inert]')) return;
    const previousFocus = document.activeElement;
    const isTopSheet = () => (
      [...document.querySelectorAll('[data-live-sheet]')].filter(sheet => !sheet.closest('[inert], [hidden]')).at(-1) === node
    );
    void tick().then(() => {
      if (node.isConnected && isTopSheet()) node.focus({ preventScroll: true });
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
      const controls = [...node.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')]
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
        const focusFellBack = document.activeElement === document.body || node.contains(document.activeElement);
        if (focusFellBack && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      }
    };
  }
</script>

<div class="scrim" transition:fade|global={{ duration: 190 }}>
  <button class="scrim-backdrop" type="button" tabindex="-1" aria-label={closeLabel} {disabled} onclick={onClose}></button>
  <div class={['sheet', className]} role="dialog" aria-modal="true" aria-label={label} tabindex="-1"
    data-live-sheet use:manageFocus transition:fly|global={{ y: 34, duration: 260, opacity: 0.98 }}>
    {@render children()}
  </div>
</div>
