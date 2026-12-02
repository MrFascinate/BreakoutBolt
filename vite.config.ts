import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      // index.html is Breakout Bolt (3D); 2d.html keeps the original Phaser version playable;
      // scifly.html is Sci-Fly Skedaddle, the same engine with a different hero, cast and set
      input: { main: 'index.html', play2d: '2d.html', scifly: 'scifly.html' },
    },
  },
  server: {
    port: 3000,
  },
});
