import { createMiddleware } from 'hono/factory';
import { verify } from 'hono/jwt';
import type { AppEnv, AuthUser } from '../types';

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized: Missing token' }, 401);
  }

  const token = authHeader.slice(7);
  try {
    const payload = await verify(token, c.env.JWT_SECRET, 'HS256');
    c.set('user', {
      sub: String(payload.sub),
      username: String(payload.username),
      displayName: String(payload.displayName),
    } satisfies AuthUser);
    await next();
  } catch {
    return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
  }
});