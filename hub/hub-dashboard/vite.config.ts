import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        // Same /espn/ route as nginx.conf, so `npm run dev` works unchanged.
        // Keep the trailing slash: Vite matches by prefix.
        proxy: {
          '/espn/': {
            target: 'https://site.api.espn.com',
            changeOrigin: true,
            rewrite: (p: string) => p.replace(/^\/espn/, ''),
          },
        },
      },
      // Press Box Live is served at the root of port 3016; relative paths like the apps'.
      base: './',
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
