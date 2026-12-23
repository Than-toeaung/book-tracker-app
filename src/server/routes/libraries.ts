import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { drizzle } from 'drizzle-orm/d1';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  books,
  libraries,
  libraryMembers,
  loans,
  users,
} from '../db/schema';
import { requireAuth } from '../middleware/auth';
import { hashPassword } from '../utils/crypto';
import { getActiveMembership, isStaffRole } from '../utils/libraryAuth';
import {
  createLibraryBookSchema,
  createLibrarySchema,
  createMemberSchema,
  updateLibraryBookSchema,
  updateMemberSchema,
} from '../../shared/schemas/library';
import type { AppEnv } from '../types';
import { rankBooksBySearch } from '../../shared/utils/myanmarSearch';

const libraryRoutes = new Hono<AppEnv>();

libraryRoutes.use('*', requireAuth);

// GET /api/libraries — List all libraries the user belongs to
libraryRoutes.get('/', async (c) => {
  const authUser = c.get('user');
  const db = drizzle(c.env.DB);

  const myLibs = await db
    .select({
      id: libraries.id,
      name: libraries.name,
      description: libraries.description,
      isPersonal: libraries.isPersonal,
      ownerId: libraries.ownerId,
      role: libraryMembers.role,
      memberId: libraryMembers.id,
      createdAt: libraries.createdAt,
    })
    .from(libraryMembers)
    .innerJoin(libraries, eq(libraryMembers.libraryId, libraries.id))
    .where(
      and(
        eq(libraryMembers.userId, authUser.sub),
        eq(libraryMembers.status, 'active')
      )
    )
    .orderBy(desc(libraries.isPersonal), desc(libraries.createdAt))
    .all();

  return c.json({ libraries: myLibs });
});

// POST /api/libraries — Create a new shared library
libraryRoutes.post(
  '/',
  zValidator('json', createLibrarySchema),
  async (c) => {
    const authUser = c.get('user');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const now = Date.now();
    const libId = crypto.randomUUID();
    const memberId = crypto.randomUUID();

    await db.batch([
      db.insert(libraries).values({
        id: libId,
        ownerId: authUser.sub,
        name: body.name,
        description: body.description || null,
        isPersonal: 0,
        createdAt: now,
      }),
      db.insert(libraryMembers).values({
        id: memberId,
        libraryId: libId,
        userId: authUser.sub,
        fullName: authUser.displayName,
        role: 'owner',
        status: 'active',
        registeredBy: authUser.sub,
        createdAt: now,
      }),
    ]);

    return c.json({ id: libId, name: body.name }, 201);
  }
);

// GET /api/libraries/:libId/dashboard — Summary stats
libraryRoutes.get('/:libId/dashboard', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership) {
    return c.json({ error: 'ဒီ Library ကို ဝင်ရောက်ခွင့် မရှိပါ' }, 403);
  }

  const [libBooks, libMembers, activeLoans] = await Promise.all([
    db
      .select({
        totalCopies: books.totalCopies,
        availableCopies: books.availableCopies,
      })
      .from(books)
      .where(eq(books.libraryId, libId))
      .all(),
    db
      .select({ id: libraryMembers.id })
      .from(libraryMembers)
      .where(
        and(
          eq(libraryMembers.libraryId, libId),
          eq(libraryMembers.status, 'active')
        )
      )
      .all(),
    db
      .select({ dueDate: loans.dueDate })
      .from(loans)
      .where(and(eq(loans.libraryId, libId), eq(loans.status, 'borrowed')))
      .all(),
  ]);

  const now = Date.now();
  const totalCopies = libBooks.reduce((sum, b) => sum + b.totalCopies, 0);
  const availableCopies = libBooks.reduce((sum, b) => sum + b.availableCopies, 0);
  const overdueLoans = activeLoans.filter((l) => l.dueDate < now).length;

  return c.json({
    role: membership.role,
    stats: {
      totalBooks: libBooks.length,
      totalCopies,
      availableCopies,
      totalMembers: libMembers.length,
      activeLoans: activeLoans.length,
      overdueLoans,
    },
  });
});

// ========================
// LIBRARY MEMBERS (Owner/Librarian registers members)
// ========================

// GET /api/libraries/:libId/members
libraryRoutes.get('/:libId/members', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership || !isStaffRole(membership.role)) {
    return c.json({ error: 'Member စာရင်းကို Owner/Librarian သာ ကြည့်နိုင်ပါတယ်' }, 403);
  }

  const [membersList, activeLoans] = await Promise.all([
    db
      .select({
        id: libraryMembers.id,
        userId: libraryMembers.userId,
        memberCode: libraryMembers.memberCode,
        fullName: libraryMembers.fullName,
        phone: libraryMembers.phone,
        role: libraryMembers.role,
        status: libraryMembers.status,
        createdAt: libraryMembers.createdAt,
      })
      .from(libraryMembers)
      .where(eq(libraryMembers.libraryId, libId))
      .orderBy(desc(libraryMembers.createdAt))
      .all(),
    db
      .select({ memberId: loans.memberId })
      .from(loans)
      .where(and(eq(loans.libraryId, libId), eq(loans.status, 'borrowed')))
      .all(),
  ]);

  const loanCountMap = new Map<string, number>();
  for (const l of activeLoans) {
    loanCountMap.set(l.memberId, (loanCountMap.get(l.memberId) ?? 0) + 1);
  }

  const members = membersList.map((m) => ({
    ...m,
    hasLogin: Boolean(m.userId),
    activeLoansCount: loanCountMap.get(m.id) ?? 0,
  }));

  return c.json({ members });
});

// POST /api/libraries/:libId/members (Register Offline OR Login-enabled Member)
libraryRoutes.post(
  '/:libId/members',
  zValidator('json', createMemberSchema),
  async (c) => {
    const authUser = c.get('user');
    const libId = c.req.param('libId');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const membership = await getActiveMembership(db, libId, authUser.sub);
    if (!membership || !isStaffRole(membership.role)) {
      return c.json({ error: 'Member Register လုပ်ခွင့် မရှိပါ' }, 403);
    }

    const memberCode = body.memberCode || null;
    if (memberCode) {
      const dupCode = await db
        .select({ id: libraryMembers.id })
        .from(libraryMembers)
        .where(
          and(
            eq(libraryMembers.libraryId, libId),
            eq(libraryMembers.memberCode, memberCode)
          )
        )
        .get();

      if (dupCode) {
        return c.json({ error: `Member Code "${memberCode}" ရှိပြီးသား ဖြစ်နေပါတယ်` }, 409);
      }
    }

    const now = Date.now();
    const newMemberId = crypto.randomUUID();
    const phone = body.phone || null;

    if (body.createLoginAccount && body.username && body.password) {
      const normalizedUsername = body.username.toLowerCase();
      const existingUser = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, normalizedUsername))
        .get();

      if (existingUser) {
        return c.json(
          { error: 'ဒီ Username ကို အသုံးပြုပြီးသား ဖြစ်နေပါတယ်၊ တခြား Username ရွေးပါ' },
          409
        );
      }

      if (phone) {
        const existingPhone = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.phone, phone))
          .get();
        if (existingPhone) {
          return c.json({ error: 'ဒီဖုန်းနံပါတ်နဲ့ Account ရှိပြီးသား ဖြစ်နေပါတယ်' }, 409);
        }
      }

      const newUserId = crypto.randomUUID();
      const personalLibId = crypto.randomUUID();
      const personalMemberId = crypto.randomUUID();
      const passwordHash = await hashPassword(body.password);

      // Atomic Batch: Create User Account + Personal Shelf + Add to Owner's Library
      await db.batch([
        db.insert(users).values({
          id: newUserId,
          username: normalizedUsername,
          displayName: body.fullName,
          phone,
          passwordHash,
          createdAt: now,
        }),
        db.insert(libraries).values({
          id: personalLibId,
          ownerId: newUserId,
          name: 'My Personal Shelf',
          description: 'ကိုယ်ပိုင်စာအုပ်စင်',
          isPersonal: 1,
          createdAt: now,
        }),
        db.insert(libraryMembers).values({
          id: personalMemberId,
          libraryId: personalLibId,
          userId: newUserId,
          fullName: body.fullName,
          phone,
          role: 'owner',
          status: 'active',
          registeredBy: newUserId,
          createdAt: now,
        }),
        db.insert(libraryMembers).values({
          id: newMemberId,
          libraryId: libId,
          userId: newUserId,
          memberCode,
          fullName: body.fullName,
          phone,
          role: body.role,
          status: 'active',
          registeredBy: authUser.sub,
          createdAt: now,
        }),
      ]);

      return c.json(
        { id: newMemberId, userId: newUserId, username: normalizedUsername },
        201
      );
    }

    // Offline / Managed Member (No login required)
    await db.insert(libraryMembers).values({
      id: newMemberId,
      libraryId: libId,
      userId: null,
      memberCode,
      fullName: body.fullName,
      phone,
      role: body.role,
      status: 'active',
      registeredBy: authUser.sub,
      createdAt: now,
    });

    return c.json({ id: newMemberId, userId: null }, 201);
  }
);

// PATCH /api/libraries/:libId/members/:memberId
libraryRoutes.patch(
  '/:libId/members/:memberId',
  zValidator('json', updateMemberSchema),
  async (c) => {
    const authUser = c.get('user');
    const libId = c.req.param('libId');
    const memberId = c.req.param('memberId');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const membership = await getActiveMembership(db, libId, authUser.sub);
    if (!membership || !isStaffRole(membership.role)) {
      return c.json({ error: 'Member ပြင်ဆင်ခွင့် မရှိပါ' }, 403);
    }

    const target = await db
      .select()
      .from(libraryMembers)
      .where(
        and(eq(libraryMembers.id, memberId), eq(libraryMembers.libraryId, libId))
      )
      .get();

    if (!target) {
      return c.json({ error: 'Member ကို ရှာမတွေ့ပါ' }, 404);
    }
    if (target.role === 'owner') {
      return c.json({ error: 'Owner ကို suspend/role ပြောင်း၍ မရပါ' }, 400);
    }

    await db
      .update(libraryMembers)
      .set({
        fullName: body.fullName ?? target.fullName,
        phone: body.phone !== undefined ? body.phone || null : target.phone,
        role: body.role ?? target.role,
        status: body.status ?? target.status,
      })
      .where(eq(libraryMembers.id, memberId));

    return c.json({ updated: true });
  }
);

// ========================
// LIBRARY BOOKS CATALOG
// ========================

// GET /api/libraries/:libId/books?q=search (Myanmar Unicode + Visual ေ + Multi-token ranked)
libraryRoutes.get('/:libId/books', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const q = c.req.query('q');
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership) {
    return c.json({ error: 'You do not have access to this library' }, 403);
  }

  const list = await db
    .select()
    .from(books)
    .where(eq(books.libraryId, libId))
    .orderBy(desc(books.createdAt))
    .all();

  const ranked = rankBooksBySearch(list, q);

  return c.json({
    books: ranked.map((b) => ({
      ...b,
      isTranslation: Boolean(b.isTranslation),
    })),
  });
});

// POST /api/libraries/:libId/books (Add book to library inventory)
libraryRoutes.post(
  '/:libId/books',
  zValidator('json', createLibraryBookSchema),
  async (c) => {
    const authUser = c.get('user');
    const libId = c.req.param('libId');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const membership = await getActiveMembership(db, libId, authUser.sub);
    if (!membership || !isStaffRole(membership.role)) {
      return c.json({ error: 'Library ထဲ စာအုပ်ထည့်ခွင့် မရှိပါ' }, 403);
    }

    const bookId = crypto.randomUUID();
    const now = Date.now();

    await db.insert(books).values({
      id: bookId,
      libraryId: libId,
      title: body.title,
      author: body.author,
      isTranslation: body.isTranslation ? 1 : 0,
      originalTitle: body.isTranslation ? body.originalTitle || null : null,
      originalAuthor: body.isTranslation ? body.originalAuthor || null : null,
      isbn: body.isbn || null,
      category: body.category || null,
      totalPages: body.totalPages,
      totalCopies: body.totalCopies,
      availableCopies: body.totalCopies,
      createdAt: now,
    });

    return c.json({ id: bookId }, 201);
  }
);

// PATCH /api/libraries/:libId/books/:bookId (Edit book details & inventory safely)
libraryRoutes.patch(
  '/:libId/books/:bookId',
  zValidator('json', updateLibraryBookSchema),
  async (c) => {
    const authUser = c.get('user');
    const libId = c.req.param('libId');
    const bookId = c.req.param('bookId');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const membership = await getActiveMembership(db, libId, authUser.sub);
    if (!membership || !isStaffRole(membership.role)) {
      return c.json({ error: 'Only owners or librarians can edit books' }, 403);
    }

    const existing = await db
      .select()
      .from(books)
      .where(and(eq(books.id, bookId), eq(books.libraryId, libId)))
      .get();

    if (!existing) {
      return c.json({ error: 'Book not found' }, 404);
    }

    const nextIsTranslation =
      body.isTranslation !== undefined
        ? body.isTranslation
        : Boolean(existing.isTranslation);

    const nextOriginalTitle = nextIsTranslation
      ? body.originalTitle !== undefined
        ? body.originalTitle?.trim() || null
        : existing.originalTitle
      : null;

    const nextOriginalAuthor = nextIsTranslation
      ? body.originalAuthor !== undefined
        ? body.originalAuthor?.trim() || null
        : existing.originalAuthor
      : null;

    const baseUpdate = {
      title: body.title ?? existing.title,
      author: body.author ?? existing.author,
      isTranslation: nextIsTranslation ? 1 : 0,
      originalTitle: nextOriginalTitle,
      originalAuthor: nextOriginalAuthor,
      isbn:
        body.isbn !== undefined ? body.isbn?.trim() || null : existing.isbn,
      category:
        body.category !== undefined
          ? body.category?.trim() || null
          : existing.category,
      totalPages: body.totalPages ?? existing.totalPages,
    };

    if (body.totalCopies !== undefined) {
      // Atomic check: totalCopies cannot drop below currently borrowed copies (total - available)
      const updatedRows = await db
        .update(books)
        .set({
          ...baseUpdate,
          totalCopies: body.totalCopies,
          availableCopies: sql`${body.totalCopies} - (${books.totalCopies} - ${books.availableCopies})`,
        })
        .where(
          and(
            eq(books.id, bookId),
            eq(books.libraryId, libId),
            sql`(${books.totalCopies} - ${books.availableCopies}) <= ${body.totalCopies}`
          )
        )
        .returning();

      if (updatedRows.length === 0) {
        const borrowed = Math.max(0, existing.totalCopies - existing.availableCopies);
        return c.json(
          {
            error: `Cannot set total copies below ${borrowed} currently borrowed copy(ies)`,
          },
          400
        );
      }

      const b = updatedRows[0];
      return c.json({
        book: { ...b, isTranslation: Boolean(b.isTranslation) },
      });
    }

    const updatedRows = await db
      .update(books)
      .set(baseUpdate)
      .where(and(eq(books.id, bookId), eq(books.libraryId, libId)))
      .returning();

    const b = updatedRows[0];
    return c.json({
      book: { ...b, isTranslation: Boolean(b.isTranslation) },
    });
  }
);

// DELETE /api/libraries/:libId/books/:bookId
libraryRoutes.delete('/:libId/books/:bookId', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const bookId = c.req.param('bookId');
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership || !isStaffRole(membership.role)) {
    return c.json({ error: 'Only owners or librarians can delete books' }, 403);
  }

  const existingBook = await db
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.libraryId, libId)))
    .get();

  if (!existingBook) {
    return c.json({ error: 'Book not found' }, 404);
  }

  const existingLoan = await db
    .select({ id: loans.id })
    .from(loans)
    .where(and(eq(loans.bookId, bookId), eq(loans.libraryId, libId)))
    .get();

  if (existingLoan) {
    return c.json(
      { error: 'Cannot delete a book that has lending history' },
      400
    );
  }

  await db
    .delete(books)
    .where(and(eq(books.id, bookId), eq(books.libraryId, libId)));

  return c.json({ deleted: true });
});

export default libraryRoutes;