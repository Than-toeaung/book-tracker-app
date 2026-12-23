import { Hono } from 'hono';
import { cors } from 'hono/cors';
import authRoutes from './routes/auth';
import readingRoutes from './routes/reading';
import libraryRoutes from './routes/libraries';
import loanRoutes from './routes/loans';
import type { AppEnv } from './types';

const app = new Hono<AppEnv>().basePath('/api');

app.use(
  '*',
  cors({
    origin: [
      'http://localhost:5173',
      'https://localhost',
      'capacitor://localhost',
    ],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/health', async (c) => {
  const result = await c.env.DB.prepare('SELECT 1 AS ok').first();
  return c.json({ status: 'ok', db: result?.ok === 1 });
});

app.route('/auth', authRoutes);
app.route('/reading', readingRoutes);
app.route('/libraries', libraryRoutes);
app.route('/libraries', loanRoutes);

export default app;