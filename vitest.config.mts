import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': raiz,
      // Next.js resuelve `server-only` internamente: en el servidor es un
      // módulo vacío y en el cliente falla el build. Las pruebas corren en
      // Node como servidor, así que usan el mismo módulo vacío.
      'server-only': path.join(raiz, 'node_modules/next/dist/compiled/server-only/empty.js'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
