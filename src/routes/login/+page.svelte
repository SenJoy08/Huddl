<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, tick } from 'svelte';
  import AuthShell from '#lib/components/AuthShell.svelte';
  import {
    getSession,
    signIn,
    signInWithGoogle,
    resetPassword
  } from '#lib/auth/session.js';

  let email = '';
  let password = '';
  let error = '';
  let notice = '';
  let googleError = '';
  let loading = false;
  let googleLoading = false;
  let showPassword = false;
  let recoveryRequested = false;
  /** @type {HTMLInputElement | undefined} */
  let emailField;

  onMount(async () => {
    recoveryRequested = page.url.searchParams.get('reset') === '1';
    if (recoveryRequested) {
      await tick();
      emailField?.focus();
      return;
    }
    const session = await getSession();

    if (session) {
      goto('/');
    }
  });

  async function login() {
    error = '';
    notice = '';

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      error = 'Enter your email.';
      return;
    }

    if (!password) {
      error = 'Enter your password.';
      return;
    }

    if (loading || googleLoading) return;
    loading = true;

    try {
      const { error: authError } = await signIn(cleanEmail, password);
      if (authError) {
        error = authError.message || 'Could not log in. Check your details and try again.';
        return;
      }
      goto('/');
    } catch (loginError) {
      console.error('Login failed:', loginError);
      error = 'Could not log in right now. Check your connection and try again.';
    } finally {
      loading = false;
    }
  }

  async function handleForgotPassword() {
    error = '';
    notice = '';

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      error = 'Enter your email first.';
      return;
    }

    if (loading || googleLoading) return;
    loading = true;

    try {
      const { error: resetError } = await resetPassword(cleanEmail);
      if (resetError) {
        error = resetError.message || 'Could not send the password reset email.';
        return;
      }
      notice = 'If an account exists for that email, a reset link will arrive shortly.';
    } catch (resetError) {
      console.error('Password reset request failed:', resetError);
      error = 'Could not send the reset email right now. Check your connection and try again.';
    } finally {
      loading = false;
    }
  }
  async function googleLogin() {
    if (loading || googleLoading) return;
    googleError = '';
    googleLoading = true;
    try {
      const { error: oauthError } = await signInWithGoogle();
      if (oauthError) throw oauthError;
    } catch (oauthError) {
      console.error('Google sign-in failed:', oauthError);
      googleError = 'Could not start Google sign-in. Please try again.';
    } finally {
      googleLoading = false;
    }
  }
</script>

<svelte:head><title>Sign in · Huddl</title></svelte:head>

  {#snippet emailForm()}
    <form class="form" onsubmit={(event) => { event.preventDefault(); if (recoveryRequested) handleForgotPassword(); else login(); }}>
      <label>Email
        <input
          type="email"
          bind:value={email}
          bind:this={emailField}
          placeholder="you@example.com"
          autocomplete="email"
          disabled={loading || googleLoading}
        />
      </label>

      {#if !recoveryRequested}<label>Password
        <div class="password">
          <input
            type={showPassword ? 'text' : 'password'}
            bind:value={password}
            placeholder="Your password"
            autocomplete="current-password"
            disabled={loading || googleLoading}
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onclick={() => showPassword = !showPassword}
            disabled={loading || googleLoading}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>{/if}

      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}

      {#if notice}
        <p class="notice" role="status">{notice}</p>
      {/if}

      <button class="primary" type="submit" disabled={loading || googleLoading}>
        {recoveryRequested ? (loading ? 'Sending…' : 'Send reset link') : (loading ? 'Logging in…' : 'Log in')}
      </button>

      {#if recoveryRequested}<a class="link-button" href="/login" data-sveltekit-reload>Back to sign in</a>
      {:else}<button
        class="link-button"
        type="button"
        onclick={handleForgotPassword}
        disabled={loading || googleLoading}
      >
        Forgot password?
      </button>{/if}
    </form>
  {/snippet}

<AuthShell eyebrow={recoveryRequested ? '' : 'WELCOME TO HUDDL'} title={recoveryRequested ? 'Request a reset link' : 'Find your next game.'}
  subtitle={recoveryRequested ? 'Enter the email address for your existing Huddl account.' : 'Continue with Google to create your Huddl account or sign in.'}>
  {#if !recoveryRequested}
  <button class="secondary google" type="button" onclick={googleLogin} disabled={loading || googleLoading}>
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.9z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-5l-6.6-5c-1.8 1.2-4.2 2-7 2-5.4 0-10-3.6-11.6-8.5H5.6v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.4 27.5a12 12 0 0 1 0-7.5v-5.2H5.6a20 20 0 0 0 0 18.4z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1.1 7.8 3.1l5.9-5.8A20 20 0 0 0 5.6 14.8l6.8 5.2C14 15.6 18.6 12 24 12z"/></svg>
    {googleLoading ? 'Connecting…' : 'Continue with Google'}
  </button>
  {#if googleError}
    <p class="error google-error" role="alert">{googleError}</p>
  {/if}
  {/if}

  {#if recoveryRequested}
    {@render emailForm()}
  {:else}
    <details class="legacy">
      <summary class="secondary">Sign in with email</summary>
      <p class="legacy-note">For existing accounts</p>
      {@render emailForm()}
    </details>
  {/if}
</AuthShell>

<style>
  .google{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:22px;color:#171717}

  .form{display:grid;gap:14px;margin-top:22px}.form label{display:grid;gap:6px;font:800 11px Quicksand}.form input{height:47px;width:100%;border:2px solid #171717;border-radius:15px;background:#fff;padding:0 12px;outline:0;font:700 13px Quicksand}.form input:disabled{opacity:.65}.password{display:flex;gap:7px}.password input{min-width:0}.password button{border:2px solid #171717;border-radius:13px;background:#f3f3f3;padding:0 10px;font:800 10px Quicksand}.password button:disabled,.primary:disabled,.secondary:disabled,.link-button:disabled{opacity:.55;cursor:not-allowed}.primary,.secondary{width:100%;border:2px solid #171717;border-radius:17px;padding:14px;font:900 13px Quicksand}.primary{background:#171717;color:#fff;box-shadow:-4px 5px 0 #a1a2a4}.secondary{background:#fff}.link-button{border:0;background:transparent;color:#555;font:800 11px Quicksand;padding:1px}.notice{margin:-3px 0 0;color:#31734d;font:800 11px Quicksand}.error{margin:-3px 0 0;color:#a13d3d;font:800 11px Quicksand}
  .google-error{margin:14px 0 0}
  .legacy{margin-top:20px}
  .legacy-note{color:#595959;margin:9px 0 0;font:700 12px Quicksand,Arial,sans-serif}
  .link-button{min-height:44px;display:grid;place-items:center}
  .legacy summary{box-sizing:border-box;cursor:pointer;font-size:12px}
  .legacy .form{margin-top:16px}
</style>
