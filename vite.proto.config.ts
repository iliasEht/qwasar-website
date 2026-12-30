import { defineConfig } from 'vite';

/** Baut nur den Prototyp (prototyp.html) nach dist-proto/. Die eigentliche Website bleibt davon unberührt. */
export default defineConfig({
  base: './',
  publicDir: false,
  build: { outDir: 'dist-proto', emptyOutDir: true, target: 'es2022', cssCodeSplit: false, rollupOptions: { input: 'prototyp.html' } },
});
