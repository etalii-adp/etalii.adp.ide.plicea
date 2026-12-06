// Builds the component as a library: one module, its types and its style sheet in dist.
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), dts({ include: ['src'], rollupTypes: true })],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index', cssFileName: 'outage-map' },
    rollupOptions: { external: ['react', 'react-dom', 'react/jsx-runtime', '@atlas/design-system'] },
  },
  test: { environment: 'jsdom', setupFiles: ['tests/setup.ts'] },
});
