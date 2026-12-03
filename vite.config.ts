import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'framework',
  publicDir: 'public',
  plugins: [react()],
  build: {outDir: '../dist', emptyOutDir: true},
  server: {port: 5173},
});
