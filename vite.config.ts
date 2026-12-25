import { defineConfig } from 'vite';
export default defineConfig({ root: 'src/client', base: './', define: { __BUILD__: JSON.stringify(process.env.BUILD || '') }, build: { sourcemap: false, target: ['es2020', 'safari15'], assetsDir: 'assets', chunkSizeWarningLimit: 2000 }, server: { port: 5199, strictPort: true, proxy: { '/ws': { target: 'ws://127.0.0.1:3210', ws: true } } } });
