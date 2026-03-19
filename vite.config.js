import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5000,
    allowedHosts: ['.replit.dev', '.replit.app', 'all'],
    hmr: process.env.REPLIT_DEV_DOMAIN ? {
      host: process.env.REPLIT_DEV_DOMAIN,
      protocol: 'wss',
      clientPort: 443
    } : true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
        cookieDomainRewrite: { '*': '' }
      }
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 5000
  },
  build: {
    outDir: 'dist'
  }
});
