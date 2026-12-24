import { defineConfig } from 'vite';
export default defineConfig({ root: 'src/client', base: './', build: { sourcemap: false, target: 'es2022', assetsDir: 'assets', chunkSizeWarningLimit: 2000 }, server: { port: 5199, strictPort: true, proxy: { '/ws': { target: 'ws://127.0.0.1:3210', ws: true } } } });
