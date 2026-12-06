<script>
  import { fade, fly } from 'svelte/transition';

  /** @type {{ label: string, className?: string, closeLabel: string, disabled?: boolean, onClose: () => void, children: import('svelte').Snippet }} */
  let { label, className = '', closeLabel, disabled = false, onClose, children } = $props();
</script>

<div class="scrim" transition:fade|global={{ duration: 190 }}>
  <button class="scrim-backdrop" type="button" aria-label={closeLabel} {disabled} onclick={onClose}></button>
  <section class={['sheet', className]} aria-label={label} transition:fly|global={{ y: 34, duration: 260, opacity: 0.98 }}>
    {@render children()}
  </section>
</div>
