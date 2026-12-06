<script>
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { supabase } from '#lib/supabase/client.js';

  let error = '';
  let loading = true;

  onMount(async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      // The browser client owns PKCE URL processing. Do not exchange the
      // same single-use authorization code again after initialization.
      if (params.has('error') || params.has('error_code')) {
        error = params.get('error') === 'access_denied'
          ? 'Sign-in was cancelled or denied. You can try again.'
          : 'Sign-in could not be completed. Return to sign-in and try again.';
        loading = false;
        return;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        error = 'This confirmation link is invalid or has expired, or sign-in did not complete. Return to login and try again.';
        loading = false;
        return;
      }

      const { data: authData, error: userError } = await supabase.auth.getUser();
      if (userError || !authData.user) throw userError || new Error('Missing authenticated user.');
      const safeNext = '/onboarding';

      if (authData.user) {
        const { data: ownProfile, error: profileError } = await supabase.rpc('get_own_contact_profile');

        // A read failure should fall back to the app's normal profile gate.
        // The gate sends incomplete accounts to onboarding.
        if (profileError || ownProfile?.sports_setup_complete !== false) {
          goto('/');
          return;
        }
      }

      goto(safeNext);
    } catch (callbackError) {
      console.error('Authentication callback failed:', callbackError);
      error = 'Could not complete confirmation or sign-in. Return to login and try again.';
      loading = false;
    }
  });
</script>

<svelte:head>
  <title>Authenticating · Huddl</title>
</svelte:head>

<div class="page">
  {#if loading}
    <div class="card">
      <strong>Completing sign-in…</strong>
      <span>Please wait.</span>
    </div>
  {:else}
    <div class="card">
      <strong>Could not complete sign-in</strong>
      <span>{error}</span>
      <a href="/login">Back to login</a>
    </div>
  {/if}
</div>

<style>
  .page {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 24px;
    background: #fbfbfb;
    color: #171717;
    font-family: Nunito, Arial, sans-serif;
  }

  .card {
    width: min(100%, 360px);
    display: grid;
    gap: 8px;
    padding: 24px;
    border: 2px solid #171717;
    border-radius: 22px;
    background: #fff;
    box-shadow: -5px 6px 0 #a1a2a4;
  }

  .card strong {
    font: 900 18px Nunito, Arial, sans-serif;
  }

  .card span {
    color: #777;
    font: 700 12px Quicksand, sans-serif;
  }

  .card a {
    margin-top: 8px;
    color: #171717;
    font: 900 12px Quicksand, sans-serif;
  }
</style>
