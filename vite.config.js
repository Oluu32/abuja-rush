import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // Three.js's WebGL renderer is ~500 KB minified on its own. It is
    // lazy-loaded behind TAP TO START, so the first paint ships only the
    // small shell; allow that deferred game chunk without a noisy warning.
    chunkSizeWarningLimit: 600,
  },
})
