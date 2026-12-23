<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    closePasswordSheet,
    passwordDraft,
    focusFormControl,
    passwordSaving,
    changePassword,
    sendPasswordCode
  } = $props();
</script>

<Sheet label="Change password" closeLabel="Close change password" onClose={closePasswordSheet}>
  <div class="sheet-head"><div><p class="eyebrow">SECURITY</p><h2>Change password</h2></div><button class="round" aria-label="Close" onclick={closePasswordSheet}><Icon name="close" size={20}/></button></div>
  <p class="sheet-note">Use a new password for your Huddl account.</p>
  <div class="form-field"><label for="new-password">New password</label><input id="new-password" type="password" bind:value={passwordDraft.password} autocomplete="new-password" minlength="15" placeholder="At least 15 characters" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  <div class="form-field"><label for="confirm-new-password">Confirm password</label><input id="confirm-new-password" type="password" bind:value={passwordDraft.confirmPassword} autocomplete="new-password" minlength="15" placeholder="Enter it again" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  <div class="form-field"><label for="password-change-code">Verification code, if required</label>
    <input id="password-change-code" bind:value={passwordDraft.nonce} autocomplete="one-time-code" inputmode="numeric" />
    <button type="button" class="tiny" disabled={passwordSaving} onclick={sendPasswordCode}>Send verification code</button>
  </div>
  <button class="primary" disabled={passwordSaving} onclick={changePassword}>{passwordSaving ? 'Updating…' : 'Update password'}</button>
</Sheet>
