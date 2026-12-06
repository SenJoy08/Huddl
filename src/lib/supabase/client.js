import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from "$app/env/public";

if (!PUBLIC_SUPABASE_URL || !PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase configuration. Set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY in the project-root .env file before building, or configure them in your deployment environment."
  );
}

export const supabase = createBrowserClient(
  PUBLIC_SUPABASE_URL,
  PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  typeof window !== 'undefined' && window.location.pathname.replace(/\/$/, '') === '/reset-password'
    ? { auth: { detectSessionInUrl: false } }
    : undefined,
);

/** @param {import('@supabase/supabase-js').Session} recoverySession @param {string} password */
export async function updateRecoveryPassword(recoverySession, password) {
  // Isolate the verified recovery tokens from account changes in the shared client.
  const client = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storageKey: 'huddl-password-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await client.auth.setSession(recoverySession);
  if (error) return { error };
  if (data.user?.id !== recoverySession.user.id) return { error: new Error('This password reset link has expired.') };
  return client.auth.updateUser({ password });
}
