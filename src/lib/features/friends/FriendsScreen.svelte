<script>
  import Icon from '#lib/components/Icon.svelte';
  import { fade } from 'svelte/transition';

  let {
    avatarColorForId,
    session,
    userProfile,
    navigate,
    search = $bindable(),
    focusFormControl,
    friendsLoadError,
    friendList,
    friendCandidates,
    incomingRequests,
    friendsLoading,
    refreshFriends,
    filteredIncomingRequests,
    openPlayerProfile,
    friendAction,
    acceptFriendRequest,
    declineFriendRequest,
    searchQuery,
    displayedPeople,
    playerSearchLoading = false,
    playerSearchError = false,
    retryPlayerSearch = () => {},
    sendFriendRequest,
    acceptSearchResult,
    filteredFriends,
    removeFriend
  } = $props();
</script>

<main class="screen" transition:fade|global={{ duration: 170 }}><header class="page-head"><div><p class="eyebrow">COMMUNITY</p><h1>Friends</h1></div><button class="avatar {avatarColorForId(session?.id ?? userProfile.name)}" aria-label="Profile" onclick={() => navigate('profile')}>{session?.name?.[0]?.toUpperCase() ?? 'S'}</button></header>
  <div class="search" data-tour="player-search"><Icon name="search" size={19}/><input bind:value={search} placeholder="Search people" aria-label="Search people" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
  {#if friendsLoadError && friendList.length === 0 && friendCandidates.length === 0 && incomingRequests.length === 0}
    <div class="state-message load-state error-state">
      <strong>Couldn’t load friends</strong>
      <span>Check your connection and try again.</span>
      <button type="button" class="tiny" disabled={friendsLoading} onclick={() => refreshFriends()}>{friendsLoading ? 'Retrying…' : 'Try again'}</button>
    </div>
  {:else if friendsLoading && friendList.length === 0 && friendCandidates.length === 0 && incomingRequests.length === 0}
    <div class="friend-skeleton-list" aria-label="Loading friends">
      {#each [1, 2, 3, 4] as item (item)}
        <div class="friend-skeleton"><span class="skeleton-avatar"></span><span class="skeleton-copy"><span class="skeleton-line medium"></span><span class="skeleton-line short"></span></span><span class="skeleton-action"></span></div>
      {/each}
    </div>
  {/if}
  {#if filteredIncomingRequests.length > 0}
    <section class="panel compact-panel"><div class="panel-head"><h2>Friend requests</h2><span class="request-count">{filteredIncomingRequests.length} waiting</span></div>{#each filteredIncomingRequests as request}<div class="request-row"><button type="button" class="request-person" onclick={() => openPlayerProfile(request.senderId, request)}><span class="friend-avatar {avatarColorForId(request.senderId)}">{(request.name?.[0] ?? request.handle?.replace(/^@+/, '')?.[0] ?? '?').toUpperCase()}</span><span class="friend-copy"><strong>{request.name}</strong><small>{request.handle} · {request.sports}</small></span></button><button class="request-action accept" disabled={Boolean(friendAction)} onclick={() => acceptFriendRequest(request)}>{friendAction === `accept:${request.id}` ? 'Accepting…' : 'Accept'}</button><button class="request-action decline" disabled={Boolean(friendAction)} onclick={() => declineFriendRequest(request)}>{friendAction === `decline:${request.id}` ? 'Declining…' : 'Decline'}</button></div>{/each}</section>
  {/if}
  {#if searchQuery || (!friendsLoadError && !friendsLoading) || displayedPeople.length > 0}
  <section class="friends-section"><div class="section-head"><h2>{searchQuery ? 'Search results' : 'Find people'}</h2>
    <span role="status">{searchQuery && playerSearchLoading ? 'Searching players…' : searchQuery && playerSearchError ? 'Search unavailable' : searchQuery || displayedPeople.length ? displayedPeople.length + (displayedPeople.length === 1 ? ' player found' : ' players found') : ''}</span>
  </div>
  {#if searchQuery && playerSearchError}
    <p>Couldn’t search players. <button class="tiny" onclick={() => retryPlayerSearch()}>Retry search</button></p>
  {:else if !playerSearchLoading && displayedPeople.length === 0}
    <div class="state-message"><strong>{searchQuery ? 'No players found' : 'Find someone to play with'}</strong>
      <span>{searchQuery ? 'Try a different name or handle.' : 'Search by name or handle to send a friend request.'}</span>
      {#if searchQuery}<button type="button" class="tiny" onclick={() => search = ''}>Clear search</button>{/if}
    </div>
  {/if}
<div class="list">{#each displayedPeople as candidate (candidate.id)}<div class="friend-row"><button class="friend-main" onclick={() => openPlayerProfile(candidate.id, candidate)}><span class="friend-avatar {avatarColorForId(candidate.id)}">{(candidate.name?.[0] ?? candidate.handle?.replace(/^@+/, '')?.[0] ?? '?').toUpperCase()}</span><span class="friend-copy"><strong>{candidate.name}</strong><small>{candidate.handle} · {candidate.sports}</small></span></button>{#if searchQuery}{#if candidate.relation === 'none'}<button class="tiny" disabled={Boolean(friendAction)} onclick={() => sendFriendRequest(candidate)}>{friendAction === `send:${candidate.id}` ? 'Sending…' : 'Add'}</button>{:else if candidate.relation === 'outgoing'}<button class="tiny" disabled>Pending</button>{:else if candidate.relation === 'incoming' && candidate.requestId}<button class="tiny" disabled={Boolean(friendAction)} onclick={() => acceptSearchResult(candidate)}>{friendAction === `accept:${candidate.requestId}` ? 'Accepting…' : 'Accept'}</button>{:else}<button class="tiny" disabled>Friends</button>{/if}{:else}<button class="tiny" disabled={Boolean(friendAction)} onclick={() => sendFriendRequest(candidate)}>{friendAction === `send:${candidate.id}` ? 'Sending…' : 'Add'}</button>{/if}</div>{/each}</div></section>
  {/if}
  {#if !searchQuery && (!friendsLoading && !friendsLoadError || filteredFriends.length > 0)}
    <section class="friends-section"><div class="section-head"><h2>Your friends</h2><span>{filteredFriends.length} {filteredFriends.length === 1 ? 'friend' : 'friends'}</span></div>
      {#if filteredFriends.length === 0}<p>No friends yet. Accepted requests will appear here.</p>{/if}
      <div class="list">{#each filteredFriends as friend}<div class="friend-row"><button class="friend-main" onclick={() => openPlayerProfile(friend.id, friend)}><span class="friend-avatar {avatarColorForId(friend.id)}">{(friend.name?.[0] ?? friend.handle?.replace(/^@+/, '')?.[0] ?? '?').toUpperCase()}</span><span class="friend-copy"><strong>{friend.name}</strong><small>{friend.handle} · {friend.sports}</small></span><span class="status">{friend.status}</span></button><button class="tiny" disabled={Boolean(friendAction)} onclick={() => removeFriend(friend)}>{friendAction === `remove:${friend.id}` ? 'Removing…' : 'Remove'}</button></div>{/each}</div>
    </section>
  {/if}
</main>
