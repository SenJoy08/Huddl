/**
 * @param {Pick<import('@supabase/supabase-js').SupabaseClient['auth'], 'exchangeCodeForSession' | 'onAuthStateChange'>} auth
 * @param {URL} url
 */
export async function redeemRecoveryLink(auth, url) {
  const params = url.searchParams;
  const code = params.get('code');
  if (!code || params.has('error') || params.has('error_code')) return null;

  /** @type {string | undefined} */
  let recoveredToken;
  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recoveredToken = session?.access_token;
  });
  try {
    const { data, error } = await auth.exchangeCodeForSession(code);
    if (error || !data.session || data.session.access_token !== recoveredToken) return null;
    return data.session;
  } finally {
    subscription.unsubscribe();
  }
}
