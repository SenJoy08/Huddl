import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

/** @param {URL} url */
function connectionSource(url) {
  if (url.hostname !== 'localhost' && !url.hostname.includes('.')) {
    throw new Error('PUBLIC_SUPABASE_URL must use a DNS name or an IPv4 loopback address.');
  }
  return /** @type {`${string}://${string}.${string}` | `${string}://localhost` | `${string}://localhost:${number}`} */ (url.origin);
}

export default defineConfig(({ mode }) => {
  const { PUBLIC_SUPABASE_URL } = loadEnv(mode, '.', 'PUBLIC_');
  const api = PUBLIC_SUPABASE_URL ? new URL(PUBLIC_SUPABASE_URL) : null;
  const websocket = api && new URL(api.origin);
  if (websocket && api) websocket.protocol = api.protocol === 'https:' ? 'wss:' : 'ws:';

  return {
    plugins: [sveltekit({
      adapter: adapter(),
      csp: {
        directives: {
          'default-src': ['self'],
          'script-src': ['self'],
          'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
          'font-src': ['self', 'https://fonts.gstatic.com'],
          'connect-src': api && websocket ? [
            'self',
            connectionSource(api),
            connectionSource(websocket)
          ] : ['self'],
          'img-src': ['self', 'data:'],
          'base-uri': ['self'],
          'object-src': ['none'],
          'frame-ancestors': ['none']
        }
      }
    })]
  };
});
