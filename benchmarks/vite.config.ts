import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => ({
  build: {
    manifest: true,
    outDir: mode === 'measurement' ? 'dist/measurement' : 'dist/app',
    rollupOptions: {
      input: {
        ...(mode === 'measurement' ? {} : { dashboard: fileURLToPath(new URL('./index.html', import.meta.url)) }),
        'table-c2': fileURLToPath(new URL('./table/c2.html', import.meta.url)),
        'table-ag': fileURLToPath(new URL('./table/ag.html', import.meta.url)),
        ...(mode === 'measurement'
          ? {
              'interaction-c2': fileURLToPath(new URL('./table/interaction-c2.html', import.meta.url)),
              'interaction-ag': fileURLToPath(new URL('./table/interaction-ag.html', import.meta.url)),
            }
          : {}),
      },
    },
  },
}))
