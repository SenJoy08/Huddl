<script>
  import { colorForSport } from '#lib/data/sport-colors.js';
  import Icon from '#lib/components/Icon.svelte';
  import { fade } from 'svelte/transition';

  let {
    avatarColorForId,
    session,
    userProfile,
    openProfileEditor,
    openSportsEditor,
    openEventsSheet,
    openAccountSettings,
    openNotificationSettings,
    openNotifications,
    unreadNotifications,
    openWalkthrough,
    eventAction,
    logout
  } = $props();
</script>

<main class="screen profile-screen" transition:fade|global={{ duration: 170 }}>
  <section class="profile-hero">
    <div class="profile-hero-top">
      <span class="profile-avatar {avatarColorForId(session?.id ?? userProfile.name)}">{userProfile.name?.[0]?.toUpperCase() ?? 'P'}</span>
      <button class="round" aria-label="Edit profile" onclick={openProfileEditor}><Icon name="edit" size={19}/></button>
    </div>
    <div class="profile-identity">
      <p class="eyebrow">YOUR HUDDL</p>
      <h1>{userProfile.name}</h1>
      <p class="profile-handle">{userProfile.handle}</p>
    </div>
    {#if userProfile.bio}
      <p class="bio">{userProfile.bio}</p>
    {/if}
  </section>

  <section class="panel profile-sports-panel">
    <div class="panel-head" data-tour="profile-sports">
      <div class="profile-section-title"><h2>Your sports</h2><span>{userProfile.sports.length} selected</span></div>
      <button class="tiny" aria-label="Edit sports" onclick={openSportsEditor}>Edit sports</button>
    </div>
    {#if userProfile.sports.length === 0}
      <div class="state-message profile-inline-state">No sports selected yet.</div>
    {:else}
      <div class="profile-sports-list">
        {#each userProfile.sports as sport,i}
          <div class="sport-row">
            <span class="sport-label {colorForSport(sport)}">{sport}</span>
            <span class="sport-level">{userProfile.skills[i]}</span>
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <section class="profile-settings-block">
    <p class="profile-settings-label" data-tour="profile-quick-access">QUICK ACCESS</p>
    <div class="settings profile-settings">
      <button onclick={openWalkthrough}>
        <span class="setting-leading"><span class="setting-icon preferences"><Icon name="bolt" size={17}/></span><span><strong>App walkthrough</strong><small>Take a tour of Huddl</small></span></span>
        <Icon name="chevron" size={18}/>
      </button>
      <button onclick={() => openEventsSheet('joined')}>
        <span class="setting-leading"><span class="setting-icon calendar"><Icon name="calendar" size={17}/></span><span><strong>Your events</strong><small>Hosted and joined games</small></span></span>
        <Icon name="chevron" size={18}/>
      </button>
      <a class="tournaments-setting" href="/tournaments">
        <span class="setting-leading"><span class="setting-icon preferences"><Icon name="bolt" size={17}/></span><span><strong>Tournaments</strong><small>Saved and hosted brackets</small></span></span>
        <Icon name="chevron" size={18}/>
      </a>
      <button onclick={openAccountSettings}>
        <span class="setting-leading"><span class="setting-icon account"><Icon name="user" size={17}/></span><span><strong>Account settings</strong><small>Profile and password</small></span></span>
        <Icon name="chevron" size={18}/>
      </button>
      <button onclick={openNotificationSettings}>
        <span class="setting-leading"><span class="setting-icon preferences"><Icon name="settings" size={17}/></span><span><strong>Preferences</strong><small>Notifications and contact privacy</small></span></span>
        <Icon name="chevron" size={18}/>
      </button>
      <button onclick={openNotifications}>
        <span class="setting-leading"><span class="setting-icon notifications"><Icon name="bell" size={17}/></span><span><strong>Notifications</strong><small>{unreadNotifications > 0 ? unreadNotifications + ' unread update' + (unreadNotifications === 1 ? '' : 's') : "You're all caught up"}</small></span></span>
        {#if unreadNotifications > 0}<span class="setting-badge">{unreadNotifications}</span>{:else}<Icon name="chevron" size={18}/>{/if}
      </button>
    </div>
  </section>

  <button class="profile-signout" disabled={eventAction === 'logout'} onclick={logout}>
    <span><strong>{eventAction === 'logout' ? 'Signing out…' : 'Sign out'}</strong><small>End this Huddl session</small></span>
    <Icon name="chevron" size={18}/>
  </button>
</main>

<style>
  .tournaments-setting{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border:2px solid #171717;border-radius:16px;background:#e9e5ff;color:#171717}
</style>
