<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { getSession, onAuthStateChange } from '#lib/auth/session.js';
  import { loadUserProfile } from '#lib/data/profile.js';
  import HuddlWorkspace from '#lib/features/HuddlWorkspace.svelte';
  import '#lib/features/workspace.css';

  /** @type {{id: string, name: string, email: string} | null} */
  let session = $state(null);
  /** @type {import('#lib/data/profile.js').UserProfile | null} */
  let initialProfile = $state.raw(null);
  let profileError = $state('');
  let checkingAuth = $state(true);
  let tournamentRequested = $derived(page.url.searchParams.get('create') === 'tournament');

  onMount(() => {
    let version = 0;
    /** @type {string | null | undefined} */
    let currentUser;
    let mounted = true;

    /** @param {import('@supabase/supabase-js').Session | null} authSession */
    async function loadAccount(authSession) {
      if (!mounted) return;
      const user = authSession?.user;
      const id = user?.id ?? null;
      if (currentUser === id) return;
      currentUser = id;
      const current = ++version;
      session = null;
      initialProfile = null;
      profileError = '';

      if (!user) {
        checkingAuth = false;
        await goto('/login');
        return;
      }

      checkingAuth = true;
      try {
        const profile = await loadUserProfile(user.id);
        if (current !== version) return;
        if (!profile?.sportsSetupComplete) {
          await goto('/onboarding');
          return;
        }
        initialProfile = profile;
      } catch (error) {
        if (current !== version) return;
        console.error('Failed to load Huddl profile:', error);
        profileError = 'Could not load your Huddl profile.';
      } finally {
        if (current === version) checkingAuth = false;
      }
      if (current !== version) return;
      session = {
        id: user.id,
        name: initialProfile?.name ?? user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'Player',
        email: user.email ?? ''
      };
    }

    const { data: { subscription } } = onAuthStateChange((event, authSession) => {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        // Resolve application data after the auth callback releases its lock.
        queueMicrotask(() => { void loadAccount(authSession); });
      }
    });

    void getSession().then((authSession) => {
      if (currentUser === undefined) return loadAccount(authSession);
    });

    return () => {
      mounted = false;
      version++;
      subscription.unsubscribe();
    };
  });
</script>

<svelte:head><title>Huddl</title><meta name="description" content="Find people to play with." /></svelte:head>

{#if checkingAuth}
  <main class="workspace-loading" aria-busy="true">
    <h1>Huddl</h1>
    <p role="status">Opening your games…</p>
    <div class="loading-preview" aria-hidden="true"><span></span><span></span></div>
  </main>
{:else if session}
  {#key session.id}
    <HuddlWorkspace {session} {initialProfile} {profileError} {tournamentRequested} />
  {/key}
{:else}
  <div class="auth-loading">Redirecting to login…</div>
{/if}

<style>
  .workspace-loading{width:min(100%,430px);min-height:100dvh;margin:auto;padding:24px 16px;background:#fbfbfb;color:#171717}
  h1{margin:0;font:900 28px Nunito,Arial,sans-serif}
  .workspace-loading p{color:#595959}
  .loading-preview{display:grid;gap:12px}
  .loading-preview span{height:106px;border:2px solid #171717;border-radius:20px;background:#efedf4}
</style>
