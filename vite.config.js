import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: ['game.aleksandr.ipv64.net', 'localhost'],
    proxy: {
      '/socket.io': { target: 'http://127.0.0.1:3000', ws: true, changeOrigin: true },
      '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true },
    },
  },
});
