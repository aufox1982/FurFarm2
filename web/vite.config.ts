import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// В разработке запросы /api проксируются на сервер (npm run dev:server)
export default defineConfig({
  plugins: [react()],
  // время сборки web-клиента — показывается рядом с номером версии
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  server: { port: 5173, proxy: { '/api': process.env.API_URL || 'http://localhost:4000' } },
});
