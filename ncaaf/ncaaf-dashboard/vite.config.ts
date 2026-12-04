import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        // Same /espn/ and /espn-core/ routes as nginx.conf, so `npm run dev`
        // works unchanged. Keep the trailing slashes: Vite matches by prefix,
        // and '/espn' alone would also catch '/espn-core/...'.
        proxy: {
          '/espn/': {
            target: 'https://site.api.espn.com',
            changeOrigin: true,
            rewrite: (p: string) => p.replace(/^\/espn/, ''),
          },
          '/espn-core/': {
            target: 'https://sports.core.api.espn.com',
            changeOrigin: true,
            rewrite: (p: string) => p.replace(/^\/espn-core/, ''),
          },
        },
      },
      // Files load relative to the page, so one build works at the root of its own
      // port and under /<sport>/ on Press Box Live's front door (port 3016).
      base: './',
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
