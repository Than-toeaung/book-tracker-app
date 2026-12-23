import { bindings, defineConfig, defineWorker } from 'cf/config';

export default defineConfig({
  worker: defineWorker({
    name: 'book-tracker-app',
    entrypoint: './src/server/index.ts',
    compatibilityDate: '2026-12-01',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    env: {
      DB: bindings.d1({
        name: 'book-tracker-db',
        id: 'f59804be-5bfc-4317-8aa7-68312d904dbb',
      }),
      JWT_SECRET: bindings.secret(),
    },
  }),
});