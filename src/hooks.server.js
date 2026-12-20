/** @type {import('@sveltejs/kit/hooks').Handle} */
export const handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  const headers = new Headers(response.headers);
  const authCallback = /^\/(auth\/callback|reset-password)\/?$/.test(event.url.pathname);
  headers.set('Referrer-Policy', authCallback ? 'no-referrer' : 'strict-origin-when-cross-origin');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (authCallback) headers.set('Cache-Control', 'no-store');
  return new Response(response.body, {
    status: response.status, statusText: response.statusText, headers
  });
};
