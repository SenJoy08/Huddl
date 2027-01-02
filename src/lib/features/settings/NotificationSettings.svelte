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

<Sheet label="Preferences" closeLabel="Close preferences" onClose={() => profileSheet = null}>
  <div class="sheet-head"><h2>Preferences</h2><button class="round" aria-label="Close preferences" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <h3>Notifications</h3>
  <button class="toggle-row" type="button" role="switch" aria-checked={settingsDraft.eventNotifications} onclick={() => settingsDraft = { ...settingsDraft, eventNotifications: !settingsDraft.eventNotifications }}><span><strong>Event updates</strong><small>Changes, join requests and cancellations</small></span><span class:on={settingsDraft.eventNotifications} class="toggle"><span></span></span></button>
  <button class="toggle-row" type="button" role="switch" aria-checked={settingsDraft.friendNotifications} onclick={() => settingsDraft = { ...settingsDraft, friendNotifications: !settingsDraft.friendNotifications }}><span><strong>Friend updates</strong><small>Requests and connection changes</small></span><span class:on={settingsDraft.friendNotifications} class="toggle"><span></span></span></button>
  <button class="toggle-row" type="button" role="switch" aria-checked={settingsDraft.ratingNotifications} onclick={() => settingsDraft = { ...settingsDraft, ratingNotifications: !settingsDraft.ratingNotifications }}><span><strong>Rating reminders</strong><small>Prompts after completed games</small></span><span class:on={settingsDraft.ratingNotifications} class="toggle"><span></span></span></button>
  <h3>Privacy</h3>
  <button class="toggle-row" type="button" role="switch" aria-checked={settingsDraft.showContact} onclick={() => settingsDraft = { ...settingsDraft, showContact: !settingsDraft.showContact }}><span><strong>Show my phone number on my profile</strong><small>Applies after you add a number in Account settings.</small></span><span class:on={settingsDraft.showContact} class="toggle"><span></span></span></button>
  <button class="primary" disabled={settingsSaving} onclick={saveSettings}>{settingsSaving ? 'Saving…' : 'Save preferences'}</button>
</Sheet>
