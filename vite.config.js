import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true, // Слушаем все сетевые интерфейсы
    port: 5173,
    strictPort: true,
    // Разрешаем вашему домену обращаться к Vite
    allowedHosts: [
      'game.aleksandr.ipv64.net',
      'localhost'
    ],
    proxy: {
      // Проксируем WebSocket запросы на локальный Node.js сервер
      '/socket.io': {
        target: 'http://127.0.0.1:3000',
        ws: true,
        changeOrigin: true
      }
    }
  }
});