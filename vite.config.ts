import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths so the built app works from file:// and any subfolder.
  base: './',
  plugins: [
    react(),
    // Inline all JS/CSS into index.html: module scripts loaded from file://
    // are blocked by CORS in Chrome/Firefox, so the app must be one HTML file.
    viteSingleFile(),
  ],
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
