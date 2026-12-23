import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { drizzle } from 'drizzle-orm/d1';
import { and, desc, eq } from 'drizzle-orm';
import {
  books,
  libraries,
  libraryMembers,
  readingNotes,
  readingRecords,
} from '../db/schema';
import { requireAuth } from '../middleware/auth';
import {
  createNoteSchema,
  quickAddReadingSchema,
  readingStatusEnum,
  trackExistingBookSchema,
  updateReadingSchema,
} from '../../shared/schemas/reading';
import type { AppEnv } from '../types';

const readingRoutes = new Hono<AppEnv>();

// All reading routes require authentication
readingRoutes.use('*', requireAuth);

// GET /api/reading?status=reading|finished|want_to_read|paused
readingRoutes.get('/', async (c) => {
  const authUser = c.get('user');
  const statusQuery = c.req.query('status');
  const db = drizzle(c.env.DB);

  const rows = await db
    .select({
      id: readingRecords.id,
      bookId: readingRecords.bookId,
      status: readingRecords.status,
      currentPage: readingRecords.currentPage,
      totalPages: readingRecords.totalPages,
      rating: readingRecords.rating,
      review: readingRecords.review,
      startedAt: readingRecords.startedAt,
      finishedAt: readingRecords.finishedAt,
      updatedAt: readingRecords.updatedAt,
      bookTitle: books.title,
      bookAuthor: books.author,
      bookIsTranslation: books.isTranslation,
      bookOriginalTitle: books.originalTitle,
      bookOriginalAuthor: books.originalAuthor,
      bookCategory: books.category,
      bookIsbn: books.isbn,
      bookCoverUrl: books.coverUrl,
      libraryId: libraries.id,
      libraryName: libraries.name,
    })
    .from(readingRecords)
    .innerJoin(books, eq(readingRecords.bookId, books.id))
    .innerJoin(libraries, eq(books.libraryId, libraries.id))
    .where(eq(readingRecords.userId, authUser.sub))
    .orderBy(desc(readingRecords.updatedAt))
    .all();

  const stats = {
    all: rows.length,
    reading: 0,
    finished: 0,
    want_to_read: 0,
    paused: 0,
  };

  for (const r of rows) {
    if (r.status === 'reading') stats.reading++;
    else if (r.status === 'finished') stats.finished++;
    else if (r.status === 'want_to_read') stats.want_to_read++;
    else if (r.status === 'paused') stats.paused++;
  }

  const parsedStatus = statusQuery
    ? readingStatusEnum.safeParse(statusQuery)
    : null;

  const filtered =
    parsedStatus?.success
      ? rows.filter((r) => r.status === parsedStatus.data)
      : rows;

  const records = filtered.map((r) => {
    const progressPercent =
      r.totalPages > 0
        ? Math.min(100, Math.round((r.currentPage / r.totalPages) * 100))
        : r.status === 'finished'
          ? 100
          : 0;

    return {
      id: r.id,
      bookId: r.bookId,
      status: r.status,
      currentPage: r.currentPage,
      totalPages: r.totalPages,
      progressPercent,
      rating: r.rating,
      review: r.review,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      updatedAt: r.updatedAt,
      book: {
        title: r.bookTitle,
        author: r.bookAuthor,
        isTranslation: Boolean(r.bookIsTranslation),
        originalTitle: r.bookOriginalTitle,
        originalAuthor: r.bookOriginalAuthor,
        category: r.bookCategory,
        isbn: r.bookIsbn,
        coverUrl: r.bookCoverUrl,
        libraryId: r.libraryId,
        libraryName: r.libraryName,
      },
    };
  });

  return c.json({ stats, records });
});

// POST /api/reading/quick-add (Add book + reading record atomically)
readingRoutes.post(
  '/quick-add',
  zValidator('json', quickAddReadingSchema),
  async (c) => {
    const authUser = c.get('user');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    let targetLibraryId = body.libraryId;

    if (targetLibraryId) {
      // Verify user has permission to add books to this library
      const membership = await db
        .select({ role: libraryMembers.role })
        .from(libraryMembers)
        .where(
          and(
            eq(libraryMembers.libraryId, targetLibraryId),
            eq(libraryMembers.userId, authUser.sub),
            eq(libraryMembers.status, 'active')
          )
        )
        .get();

      if (!membership || membership.role === 'member') {
        return c.json(
          { error: 'ဒီ Library ထဲ စာအုပ်ထည့်ခွင့် မရှိပါ' },
          403
        );
      }
    } else {
      // Default to user's Personal Shelf
      const personalLib = await db
        .select({ id: libraries.id })
        .from(libraries)
        .where(
          and(
            eq(libraries.ownerId, authUser.sub),
            eq(libraries.isPersonal, 1)
          )
        )
        .get();

      if (!personalLib) {
        return c.json({ error: 'Personal shelf ကို ရှာမတွေ့ပါ' }, 404);
      }
      targetLibraryId = personalLib.id;
    }

    const now = Date.now();
    const bookId = crypto.randomUUID();
    const recordId = crypto.randomUUID();

    let currentPage = body.currentPage ?? 0;
    if (body.status === 'finished' && body.currentPage === undefined) {
      currentPage = body.totalPages;
    }
    if (body.totalPages > 0 && currentPage > body.totalPages) {
      currentPage = body.totalPages;
    }

    const startedAt =
      body.status === 'reading' || body.status === 'finished' ? now : null;
    const finishedAt = body.status === 'finished' ? now : null;

    await db.batch([
      db.insert(books).values({
        id: bookId,
        libraryId: targetLibraryId,
        title: body.title,
        author: body.author,
        isbn: body.isbn || null,
        category: body.category || null,
        coverUrl: body.coverUrl || null,
        totalPages: body.totalPages,
        totalCopies: 1,
        availableCopies: 1,
        createdAt: now,
      }),
      db.insert(books).values({
        id: bookId,
        libraryId: targetLibraryId,
        title: body.title,
        author: body.author,
        isTranslation: body.isTranslation ? 1 : 0,
        originalTitle: body.isTranslation ? body.originalTitle || null : null,
        originalAuthor: body.isTranslation ? body.originalAuthor || null : null,
        isbn: body.isbn || null,
        category: body.category || null,
        coverUrl: body.coverUrl || null,
        totalPages: body.totalPages,
        totalCopies: 1,
        availableCopies: 1,
        createdAt: now,
      }),
    ]);

    return c.json({ id: recordId, bookId }, 201);
  }
);

// POST /api/reading/track (Track an existing book from a library)
readingRoutes.post(
  '/track',
  zValidator('json', trackExistingBookSchema),
  async (c) => {
    const authUser = c.get('user');
    const { bookId, status } = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const book = await db
      .select()
      .from(books)
      .where(eq(books.id, bookId))
      .get();

    if (!book) {
      return c.json({ error: 'စာအုပ်ကို ရှာမတွေ့ပါ' }, 404);
    }

    // Verify user belongs to the library owning this book
    const member = await db
      .select({ id: libraryMembers.id })
      .from(libraryMembers)
      .where(
        and(
          eq(libraryMembers.libraryId, book.libraryId),
          eq(libraryMembers.userId, authUser.sub),
          eq(libraryMembers.status, 'active')
        )
      )
      .get();

    if (!member) {
      return c.json({ error: 'ဒီစာအုပ်ကို ကြည့်ရှုခွင့် မရှိပါ' }, 403);
    }

    const existing = await db
      .select({ id: readingRecords.id })
      .from(readingRecords)
      .where(
        and(
          eq(readingRecords.userId, authUser.sub),
          eq(readingRecords.bookId, bookId)
        )
      )
      .get();

    if (existing) {
      return c.json(
        { error: 'ဒီစာအုပ်ကို မှတ်တမ်းထဲ ထည့်ပြီးသားဖြစ်နေပါတယ်' },
        409
      );
    }

    const now = Date.now();
    const recordId = crypto.randomUUID();

    await db.insert(readingRecords).values({
      id: recordId,
      userId: authUser.sub,
      bookId,
      status,
      currentPage: status === 'finished' ? book.totalPages : 0,
      totalPages: book.totalPages,
      startedAt: status === 'reading' || status === 'finished' ? now : null,
      finishedAt: status === 'finished' ? now : null,
      updatedAt: now,
    });

    return c.json({ id: recordId, bookId }, 201);
  }
);

// PATCH /api/reading/:id (Update progress, status, rating, review)
readingRoutes.patch(
  '/:id',
  zValidator('json', updateReadingSchema),
  async (c) => {
    const authUser = c.get('user');
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const existing = await db
      .select()
      .from(readingRecords)
      .where(
        and(eq(readingRecords.id, id), eq(readingRecords.userId, authUser.sub))
      )
      .get();

    if (!existing) {
      return c.json({ error: 'မှတ်တမ်းကို ရှာမတွေ့ပါ' }, 404);
    }

    const now = Date.now();
    const nextTotalPages = body.totalPages ?? existing.totalPages;
    let nextCurrentPage = body.currentPage ?? existing.currentPage;

    if (nextTotalPages > 0 && nextCurrentPage > nextTotalPages) {
      nextCurrentPage = nextTotalPages;
    }

    let nextStatus = body.status ?? existing.status;

    // Auto-mark finished when user reaches the last page while reading
    if (
      body.status === undefined &&
      existing.status === 'reading' &&
      nextTotalPages > 0 &&
      nextCurrentPage >= nextTotalPages
    ) {
      nextStatus = 'finished';
    }

    let nextStartedAt = existing.startedAt;
    let nextFinishedAt = existing.finishedAt;

    if (nextStatus === 'reading' && !nextStartedAt) {
      nextStartedAt = now;
    }

    if (nextStatus === 'finished') {
      if (!nextStartedAt) nextStartedAt = now;
      if (!nextFinishedAt) nextFinishedAt = now;
      if (body.currentPage === undefined && nextTotalPages > 0) {
        nextCurrentPage = nextTotalPages;
      }
    } else if (body.status && body.status !== 'finished') {
      nextFinishedAt = null;
    }

    await db
      .update(readingRecords)
      .set({
        status: nextStatus,
        currentPage: nextCurrentPage,
        totalPages: nextTotalPages,
        rating: body.rating !== undefined ? body.rating : existing.rating,
        review: body.review !== undefined ? body.review : existing.review,
        startedAt: nextStartedAt,
        finishedAt: nextFinishedAt,
        updatedAt: now,
      })
      .where(eq(readingRecords.id, id));

    return c.json({
      id,
      status: nextStatus,
      currentPage: nextCurrentPage,
      totalPages: nextTotalPages,
    });
  }
);

// DELETE /api/reading/:id
readingRoutes.delete('/:id', async (c) => {
  const authUser = c.get('user');
  const id = c.req.param('id');
  const db = drizzle(c.env.DB);

  const existing = await db
    .select({ id: readingRecords.id })
    .from(readingRecords)
    .where(
      and(eq(readingRecords.id, id), eq(readingRecords.userId, authUser.sub))
    )
    .get();

  if (!existing) {
    return c.json({ error: 'မှတ်တမ်းကို ရှာမတွေ့ပါ' }, 404);
  }

  await db.delete(readingRecords).where(eq(readingRecords.id, id));
  return c.json({ deleted: true });
});

// GET /api/reading/:id/notes (List bookmarks & notes)
readingRoutes.get('/:id/notes', async (c) => {
  const authUser = c.get('user');
  const id = c.req.param('id');
  const db = drizzle(c.env.DB);

  const ownerCheck = await db
    .select({ id: readingRecords.id })
    .from(readingRecords)
    .where(
      and(eq(readingRecords.id, id), eq(readingRecords.userId, authUser.sub))
    )
    .get();

  if (!ownerCheck) {
    return c.json({ error: 'မှတ်တမ်းကို ရှာမတွေ့ပါ' }, 404);
  }

  const notes = await db
    .select()
    .from(readingNotes)
    .where(eq(readingNotes.readingRecordId, id))
    .orderBy(desc(readingNotes.createdAt))
    .all();

  return c.json({ notes });
});

// POST /api/reading/:id/notes (Add bookmark / reading note)
readingRoutes.post(
  '/:id/notes',
  zValidator('json', createNoteSchema),
  async (c) => {
    const authUser = c.get('user');
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const ownerCheck = await db
      .select({ id: readingRecords.id })
      .from(readingRecords)
      .where(
        and(eq(readingRecords.id, id), eq(readingRecords.userId, authUser.sub))
      )
      .get();

    if (!ownerCheck) {
      return c.json({ error: 'မှတ်တမ်းကို ရှာမတွေ့ပါ' }, 404);
    }

    const noteId = crypto.randomUUID();
    const now = Date.now();

    await db.insert(readingNotes).values({
      id: noteId,
      readingRecordId: id,
      pageNumber: body.pageNumber ?? null,
      chapter: body.chapter || null,
      note: body.note,
      createdAt: now,
    });

    return c.json({ id: noteId }, 201);
  }
);

// DELETE /api/reading/:id/notes/:noteId
readingRoutes.delete('/:id/notes/:noteId', async (c) => {
  const authUser = c.get('user');
  const id = c.req.param('id');
  const noteId = c.req.param('noteId');
  const db = drizzle(c.env.DB);

  const ownerCheck = await db
    .select({ id: readingRecords.id })
    .from(readingRecords)
    .where(
      and(eq(readingRecords.id, id), eq(readingRecords.userId, authUser.sub))
    )
    .get();

  if (!ownerCheck) {
    return c.json({ error: 'မှတ်တမ်းကို ရှာမတွေ့ပါ' }, 404);
  }

  await db
    .delete(readingNotes)
    .where(
      and(eq(readingNotes.id, noteId), eq(readingNotes.readingRecordId, id))
    );

  return c.json({ deleted: true });
});

export default readingRoutes;