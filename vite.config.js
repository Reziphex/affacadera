import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRelayMiddleware } from './server/relayMiddleware.js';

function affacaderaRelayPlugin() {
  const middleware = createRelayMiddleware();
  return {
    name: 'affacadera-ephemeral-relay',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), affacaderaRelayPlugin()],
  base: './',
});
