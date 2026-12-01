<script>
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import AuthShell from '#lib/components/AuthShell.svelte';
  import { getSession, signUp, signInWithGoogle } from '#lib/auth/session.js';

  let name = '';
  let email = '';
  let password = '';
  let confirmPassword = '';
  let error = '';
  let notice = '';
  let loading = false;
  let googleLoading = false;

  onMount(async () => {
  const session = await getSession();

  if (session) goto('/');
  });

  async function signup() {
    if (loading || googleLoading) return;
    error = '';

    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      error = 'Fill in every field.';
      return;
    }

    if (!email.includes('@')) {
      error = 'Enter a valid email address.';
      return;
    }

    if (password.length < 6) {
      error = 'Password must be at least 6 characters.';
      return;
    }

    if (password !== confirmPassword) {
      error = 'Passwords do not match.';
      return;
    }

    loading = true;
    try {
      const result = await signUp(email.trim(), password, {
        data: {
          name: name.trim(),
          display_name: name.trim()
        },
        emailRedirectTo:
          typeof window !== 'undefined'
            ? `${window.location.origin}/auth/callback?next=/onboarding`
            : undefined
      });

      if (result.error) {
        error = 'Could not create your account. Check your details and try again.';
        return;
      }

      if (result.data.session) {
        goto('/onboarding');
        return;
      }

      notice = 'Account created. Check your email to confirm your account, then use the link to finish setup.';
    } catch (signupError) {
      console.error('Signup failed:', signupError);
      error = 'Could not create your account right now. Please try again.';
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

<svelte:head><title>Create account · Huddl</title></svelte:head>

<AuthShell eyebrow="CREATE YOUR HUDDL" title="Start playing." subtitle="Set up your account first. We'll personalize your games next.">
  <button class="secondary google" type="button" onclick={googleLogin} disabled={loading || googleLoading}>
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.9z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-5l-6.6-5c-1.8 1.2-4.2 2-7 2-5.4 0-10-3.6-11.6-8.5H5.6v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.4 27.5a12 12 0 0 1 0-7.5v-5.2H5.6a20 20 0 0 0 0 18.4z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1.1 7.8 3.1l5.9-5.8A20 20 0 0 0 5.6 14.8l6.8 5.2C14 15.6 18.6 12 24 12z"/></svg>
    {googleLoading ? 'Connecting…' : 'Continue with Google'}
  </button>
  <div class="divider"><span></span><small>OR CONTINUE WITH EMAIL</small><span></span></div>
  <form class="form" onsubmit={(event) => { event.preventDefault(); signup(); }} aria-busy={loading}>
    <label>Your name<input disabled={loading || googleLoading} bind:value={name} placeholder="Sanjay Shashibushan" autocomplete="name" /></label>
    <label>Email<input disabled={loading || googleLoading} type="email" bind:value={email} placeholder="you@example.com" autocomplete="email" /></label>
    <label>Password<input disabled={loading || googleLoading} type="password" bind:value={password} placeholder="At least 6 characters" autocomplete="new-password" /></label>
    <label>Confirm password<input disabled={loading || googleLoading} type="password" bind:value={confirmPassword} placeholder="Enter it again" autocomplete="new-password" /></label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
    <button class="primary" type="submit" disabled={loading || googleLoading}>{loading ? 'Creating account…' : 'Create account'}</button>
  </form>
  <div class="divider"><span></span><small>ALREADY A MEMBER?</small><span></span></div>
  <button class="secondary" type="button" onclick={() => goto('/login')} disabled={loading || googleLoading}>Log in</button>
</AuthShell>

<style>
  .google{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:22px;color:#171717}

  .form{display:grid;gap:12px;margin-top:22px}.form label{display:grid;gap:6px;font:800 11px Quicksand}.form input{height:46px;width:100%;border:2px solid #171717;border-radius:15px;background:#fff;padding:0 12px;outline:0;font:700 13px Quicksand}.primary,.secondary{width:100%;border:2px solid #171717;border-radius:17px;padding:14px;font:900 13px Quicksand}.primary:disabled,.secondary:disabled{opacity:.55;cursor:not-allowed}.primary{background:#171717;color:#fff;box-shadow:-4px 5px 0 #a1a2a4}.secondary{background:#fff}.error{margin:-2px 0 0;color:#a13d3d;font:800 11px Quicksand}.notice{margin:-2px 0 0;color:#31734d;font:800 11px Quicksand}.divider{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:9px;margin:20px 0 13px}.divider span{height:1px;background:#ddd}.divider small{color:#888;font:800 9px Quicksand;letter-spacing:.08em}
</style>
