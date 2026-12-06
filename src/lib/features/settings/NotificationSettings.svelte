<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    profileSheet = $bindable(),
    settingsDraft = $bindable(),
    settingsSaving,
    saveSettings
  } = $props();
</script>

<Sheet label="Notification preferences" closeLabel="Close preferences" onClose={() => profileSheet = null}>
  <div class="sheet-head"><div><p class="eyebrow">PREFERENCES</p><h2>Notification preferences</h2></div><button class="round" aria-label="Close" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <button class="toggle-row" type="button" onclick={() => settingsDraft = { ...settingsDraft, eventNotifications: !settingsDraft.eventNotifications }}><span><strong>Event updates</strong><small>Changes, join requests and cancellations</small></span><span class:on={settingsDraft.eventNotifications} class="toggle"><span></span></span></button>
  <button class="toggle-row" type="button" onclick={() => settingsDraft = { ...settingsDraft, friendNotifications: !settingsDraft.friendNotifications }}><span><strong>Friend updates</strong><small>Requests and connection changes</small></span><span class:on={settingsDraft.friendNotifications} class="toggle"><span></span></span></button>
  <button class="toggle-row" type="button" onclick={() => settingsDraft = { ...settingsDraft, ratingNotifications: !settingsDraft.ratingNotifications }}><span><strong>Rating reminders</strong><small>Prompts after completed games</small></span><span class:on={settingsDraft.ratingNotifications} class="toggle"><span></span></span></button>
  <button class="toggle-row" type="button" onclick={() => settingsDraft = { ...settingsDraft, showContact: !settingsDraft.showContact }}><span><strong>Show contact number</strong><small>Visible on your profile when added</small></span><span class:on={settingsDraft.showContact} class="toggle"><span></span></span></button>
  <button class="primary" disabled={settingsSaving} onclick={saveSettings}>{settingsSaving ? 'Saving…' : 'Save preferences'}</button>
</Sheet>
