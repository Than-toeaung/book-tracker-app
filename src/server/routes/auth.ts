import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { drizzle } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { users, libraries, libraryMembers } from '../db/schema';
import { hashPassword, verifyPassword } from '../utils/crypto';
import { requireAuth } from '../middleware/auth';
import { registerSchema, loginSchema } from '../../shared/schemas/auth';
import type { AppEnv } from '../types';

const authRoutes = new Hono<AppEnv>();

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// POST /api/auth/register
authRoutes.post('/register', zValidator('json', registerSchema), async (c) => {
  const { username, displayName, phone, password } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const normalizedUsername = username.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, normalizedUsername))
    .get();

  if (existing) {
    return c.json({ error: 'ဒီ Username ကို အသုံးပြုပြီးသား ဖြစ်နေပါတယ်' }, 409);
  }

  const now = Date.now();
  const userId = crypto.randomUUID();
  const personalLibId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  // Atomic D1 Batch: User + Default Personal Library + Owner Membership
  await db.batch([
    db.insert(users).values({
      id: userId,
      username: normalizedUsername,
      displayName,
      phone: phone || null,
      passwordHash,
      createdAt: now,
    }),
    db.insert(libraries).values({
      id: personalLibId,
      ownerId: userId,
      name: 'My Personal Shelf',
      description: 'ကိုယ်ပိုင်စာအုပ်စင်',
      isPersonal: 1,
      createdAt: now,
    }),
    db.insert(libraryMembers).values({
      id: memberId,
      libraryId: personalLibId,
      userId,
      fullName: displayName,
      phone: phone || null,
      role: 'owner',
      status: 'active',
      registeredBy: userId,
      createdAt: now,
    }),
  ]);

  const token = await sign(
    {
      sub: userId,
      username: normalizedUsername,
      displayName,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    },
    c.env.JWT_SECRET,
    'HS256'
  );

  return c.json(
    {
      token,
      user: { id: userId, username: normalizedUsername, displayName },
    },
    201
  );
});

// POST /api/auth/login
authRoutes.post('/login', zValidator('json', loginSchema), async (c) => {
  const { username, password } = c.req.valid('json');
  const db = drizzle(c.env.DB);

  const user = await db
    .select()
    .from(users)
    .where(eq(users.username, username.toLowerCase()))
    .get();

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return c.json({ error: 'Username သို့မဟုတ် Password မှားယွင်းနေပါတယ်' }, 401);
  }

  const token = await sign(
    {
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    },
    c.env.JWT_SECRET,
    'HS256'
  );

  return c.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    },
  });
});

// GET /api/auth/me (Protected)
authRoutes.get('/me', requireAuth, async (c) => {
  const authUser = c.get('user');
  const db = drizzle(c.env.DB);

  const myLibraries = await db
    .select({
      id: libraries.id,
      name: libraries.name,
      isPersonal: libraries.isPersonal,
      role: libraryMembers.role,
    })
    .from(libraryMembers)
    .innerJoin(libraries, eq(libraryMembers.libraryId, libraries.id))
    .where(eq(libraryMembers.userId, authUser.sub))
    .all();

  return c.json({
    user: {
      id: authUser.sub,
      username: authUser.username,
      displayName: authUser.displayName,
    },
    libraries: myLibraries,
  });
});

export default authRoutes;