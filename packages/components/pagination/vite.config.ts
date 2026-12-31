import { defineConfig } from 'vite'
import VitePluginCustomElementsManifest from 'vite-plugin-cem'
import { customLitCemPlugin } from '../../../scripts/cem-plugin-customize/index'

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    lib: {
      entry: {
        pagination: 'src/pagination.ts',
        'table-pagination': 'src/table-pagination.ts',
      },
      formats: ['es'],
    },
    minify: false,
    rollupOptions: {
      external: /^lit|@lit\/context|@c2n/,
      output: {
        // The two entries share the Pagination class; keep the shared chunk out of the dist root.
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
  plugins: [
    VitePluginCustomElementsManifest({
      files: ['src/pagination.ts', 'src/table-pagination.ts'],
      lit: true,
      output: '../custom-elements.json',
      plugins: [customLitCemPlugin()],
    }),
  ],
})
