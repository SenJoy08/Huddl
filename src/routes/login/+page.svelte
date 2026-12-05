<script>
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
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
  let loading = false;
  let googleLoading = false;
  let showPassword = false;

  onMount(async () => {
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
      notice = 'Password reset email sent. Check your inbox.';
    } catch (resetError) {
      console.error('Password reset request failed:', resetError);
      error = 'Could not send the reset email right now. Check your connection and try again.';
    } finally {
      loading = false;
    }
  }
  async function googleLogin() {
    if (loading || googleLoading) return;
    error = '';
    notice = '';
    googleLoading = true;
    try {
      const { error: oauthError } = await signInWithGoogle();
      if (oauthError) throw oauthError;
    } catch (oauthError) {
      console.error('Google sign-in failed:', oauthError);
      error = 'Could not start Google sign-in. Please try again.';
    } finally {
      googleLoading = false;
    }
  }
</script>

<svelte:head><title>Log in · Huddl</title></svelte:head>

<AuthShell eyebrow="WELCOME BACK" title="Good to see you." subtitle="Log in to find your next game and keep up with your people.">
  <button class="secondary google" type="button" onclick={googleLogin} disabled={loading || googleLoading}>
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.9z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-5l-6.6-5c-1.8 1.2-4.2 2-7 2-5.4 0-10-3.6-11.6-8.5H5.6v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.4 27.5a12 12 0 0 1 0-7.5v-5.2H5.6a20 20 0 0 0 0 18.4z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1.1 7.8 3.1l5.9-5.8A20 20 0 0 0 5.6 14.8l6.8 5.2C14 15.6 18.6 12 24 12z"/></svg>
    {googleLoading ? 'Connecting…' : 'Continue with Google'}
  </button>
  <div class="divider"><span></span><small>OR CONTINUE WITH EMAIL</small><span></span></div>
  <form class="form" onsubmit={(event) => { event.preventDefault(); login(); }}>
    <label>Email
      <input
        type="email"
        bind:value={email}
        placeholder="you@example.com"
        autocomplete="email"
        disabled={loading || googleLoading}
      />
    </label>

    <label>Password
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
          onclick={() => showPassword = !showPassword}
          disabled={loading || googleLoading}
        >
          {showPassword ? 'Hide' : 'Show'}
        </button>
      </div>
    </label>

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}

    {#if notice}
      <p class="notice" role="status">{notice}</p>
    {/if}

    <button class="primary" type="submit" disabled={loading || googleLoading}>
      {loading ? 'Logging in…' : 'Log in'}
    </button>

    <button
      class="link-button"
      type="button"
      onclick={handleForgotPassword}
      disabled={loading || googleLoading}
    >
      Forgot password?
    </button>
  </form>

  <div class="divider"><span></span><small>NEW TO HUDDL?</small><span></span></div>

  <button class="secondary" type="button" onclick={() => goto('/signup')} disabled={loading || googleLoading}>
    Create an account
  </button>
</AuthShell>

<style>
  .google{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:22px;color:#171717}

  .form{display:grid;gap:14px;margin-top:22px}.form label{display:grid;gap:6px;font:800 11px Quicksand}.form input{height:47px;width:100%;border:2px solid #171717;border-radius:15px;background:#fff;padding:0 12px;outline:0;font:700 13px Quicksand}.form input:disabled{opacity:.65}.password{display:flex;gap:7px}.password input{min-width:0}.password button{border:2px solid #171717;border-radius:13px;background:#f3f3f3;padding:0 10px;font:800 10px Quicksand}.password button:disabled,.primary:disabled,.secondary:disabled,.link-button:disabled{opacity:.55;cursor:not-allowed}.primary,.secondary{width:100%;border:2px solid #171717;border-radius:17px;padding:14px;font:900 13px Quicksand}.primary{background:#171717;color:#fff;box-shadow:-4px 5px 0 #a1a2a4}.secondary{background:#fff}.link-button{border:0;background:transparent;color:#555;font:800 11px Quicksand;padding:1px}.notice{margin:-3px 0 0;color:#31734d;font:800 11px Quicksand}.error{margin:-3px 0 0;color:#a13d3d;font:800 11px Quicksand}.divider{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:9px;margin:20px 0 13px}.divider span{height:1px;background:#ddd}.divider small{color:#888;font:800 9px Quicksand;letter-spacing:.08em}
</style>
