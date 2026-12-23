<script>
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    profileSheet = $bindable(),
    profileDraft,
    focusFormControl,
    profileEditorError,
    profileSaving,
    saveProfileEditor
  } = $props();
</script>

<Sheet label="Edit profile" closeLabel="Close edit profile" onClose={() => profileSheet = null}>
  <div class="sheet-head"><div><p class="eyebrow">PROFILE</p><h2>Edit profile</h2></div><button class="round" aria-label="Close" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <div class="form-field"><label for="profile-name">Name</label><input id="profile-name" maxlength="120" bind:value={profileDraft.name} placeholder="Your name" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  <div class="form-field"><label for="profile-handle">Handle</label><input id="profile-handle" bind:value={profileDraft.handle} placeholder="@yourhandle" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  <div class="form-field"><label for="profile-bio">Bio</label><textarea id="profile-bio" maxlength="1000" bind:value={profileDraft.bio} rows="3" placeholder="A short intro" onpointerup={focusFormControl} ontouchend={focusFormControl}></textarea></div>
  {#if profileEditorError}<p class="editor-error" role="alert">{profileEditorError}</p>{/if}
  <button class="primary" disabled={profileSaving} onclick={saveProfileEditor}>{profileSaving ? 'Saving…' : 'Save profile'}</button>
</Sheet>
