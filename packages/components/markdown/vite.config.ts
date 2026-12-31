import { defineConfig } from 'vite'
import VitePluginCustomElementsManifest from 'vite-plugin-cem'
import { customLitCemPlugin } from '../../../scripts/cem-plugin-customize/index'

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    lib: {
      entry: {
        markdown: 'src/markdown.ts',
        'streaming-markdown': 'src/streaming-markdown.ts',
      },
      formats: ['es'],
    },
    minify: false,
    rollupOptions: {
      external: /^(lit|@c2n|marked)/,
      output: {
        // The two entries share the Markdown class; keep the shared chunk out of the dist root.
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
  plugins: [
    VitePluginCustomElementsManifest({
      files: ['src/markdown.ts', 'src/streaming-markdown.ts'],
      lit: true,
      output: '../custom-elements.json',
      plugins: [customLitCemPlugin()],
    }),
  ],
})
