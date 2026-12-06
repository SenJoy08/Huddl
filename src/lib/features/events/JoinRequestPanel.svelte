<script>
  import Icon from '#lib/components/Icon.svelte';

  /** @type {{count: number, eventAction: string, openPendingRequestProfile: () => void, acceptRequest: () => void, rejectRequest: () => void}} */
  let { count, eventAction, openPendingRequestProfile, acceptRequest, rejectRequest } = $props();
</script>

{#if count > 0}
  <div class="request-box">
    <button type="button" class="request-summary" onclick={openPendingRequestProfile} aria-label="View requester profile">
      <span class="request-summary-icon"><Icon name="user" size={18}/></span>
      <span class="request-summary-copy">
        <strong>{count} join request{count === 1 ? '' : 's'}</strong>
        <span>Tap to view the requester profile.</span>
      </span>
      <Icon name="chevron" size={17}/>
    </button>
    <div class="request-actions"><button class="accept" disabled={Boolean(eventAction)} onclick={acceptRequest}>{eventAction === 'accept-request' ? 'Accepting…' : 'Accept'}</button><button class="decline" disabled={Boolean(eventAction)} onclick={rejectRequest}>{eventAction === 'reject-request' ? 'Declining…' : 'Decline'}</button></div>
  </div>
{/if}
