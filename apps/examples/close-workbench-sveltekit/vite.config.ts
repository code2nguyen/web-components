import adapter from '@sveltejs/adapter-static'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    // SvelteKit 3 reads its configuration from the plugin; there is no svelte.config.js.
    sveltekit({
      // Every route is prerendered into dist/, which apps/ui/scripts/sync-examples.mjs copies into the docs site.
      adapter: adapter({ pages: 'dist' }),
      // Served from the docs site under /demo/<id>/, in an iframe.
      paths: { base: '/web-components/demo/close-workbench-sveltekit' },
    }),
  ],
  build: {
    // `#lib/c2n.ts` registers every element the app uses in one chunk (~175 kB gzipped), loaded once before hydration.
    chunkSizeWarningLimit: 800,
  },
})
