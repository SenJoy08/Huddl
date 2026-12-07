<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    showNotifications = $bindable(),
    notificationsLoadError,
    notifications,
    notificationsLoading,
    refreshNotifications,
    handleNotificationClick,
    unreadNotifications,
    markAllNotificationsRead
  } = $props();
</script>

<Sheet label="Notifications" closeLabel="Close notifications" onClose={() => showNotifications = false} className="notification-sheet">
  <div class="sheet-head" data-tour="notifications"><div><p class="eyebrow">UPDATES</p><h2>Notifications</h2></div><button class="round" aria-label="Close" onclick={() => showNotifications = false}><Icon name="close" size={20}/></button></div>
  {#if notificationsLoadError && notifications.length === 0}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load notifications</strong>
      <span>{notificationsLoadError}</span>
      <button type="button" class="tiny" disabled={notificationsLoading} onclick={() => refreshNotifications()}>{notificationsLoading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if notificationsLoading}
    <div class="state-message load-state"><strong>Loading notifications…</strong><span>Checking for new updates.</span></div>
  {:else if notifications.length === 0}
    <div class="state-message">You're all caught up.</div>
  {:else}
    <div class="notification-list">
      {#each notifications as item (item.id)}
        <button type="button" class:unread={item.unread} class="notification-row" onclick={() => handleNotificationClick(item)}>
          <span class="notification-icon"><Icon name="bell" size={18}/></span>
          <span class="notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{item.time}</small></span>
          {#if item.unread}<span class="unread-dot"></span>{/if}
        </button>
      {/each}
    </div>
    {#if unreadNotifications > 0}<button class="secondary" onclick={markAllNotificationsRead}>Mark all as read</button>{/if}
  {/if}
</Sheet>
