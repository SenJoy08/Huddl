<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    profileSheet = $bindable(),
    session,
    accountPhone = $bindable(),
    focusFormControl,
    openPasswordSheet,
    accountSaving,
    saveAccountSettings
  } = $props();
</script>

<Sheet label="Account settings" closeLabel="Close account settings" onClose={() => profileSheet = null}>
  <div class="sheet-head"><div><p class="eyebrow">ACCOUNT</p><h2>Account settings</h2></div><button class="round" aria-label="Close" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <div class="setting-card"><span><strong>Email</strong><small>{session?.email ?? 'Not set'}</small></span><span class="setting-value">Verified</span></div>
  <div class="form-field"><label for="account-phone">Phone</label><input id="account-phone" maxlength="40" bind:value={accountPhone} placeholder="Optional phone number" inputmode="tel" disabled={accountSaving} onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  <button class="secondary" onclick={openPasswordSheet}>Change password</button>
  <button class="primary" disabled={accountSaving} onclick={saveAccountSettings}>{accountSaving ? 'Saving…' : 'Save account'}</button>
</Sheet>
