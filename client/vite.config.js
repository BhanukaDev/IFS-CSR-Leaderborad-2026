import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev the client runs on 5173 and proxies API + websocket traffic to the
// Node server on 4000. In production the Node server serves the built files.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
