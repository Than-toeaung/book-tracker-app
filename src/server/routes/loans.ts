import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { drizzle } from 'drizzle-orm/d1';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { books, libraryMembers, loans } from '../db/schema';
import { requireAuth } from '../middleware/auth';
import { getActiveMembership, isStaffRole } from '../utils/libraryAuth';
import { checkoutLoanSchema } from '../../shared/schemas/library';
import type { AppEnv } from '../types';

const loanRoutes = new Hono<AppEnv>();

loanRoutes.use('*', requireAuth);

// GET /api/libraries/:libId/loans?status=borrowed|overdue|returned|all
loanRoutes.get('/:libId/loans', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const statusFilter = c.req.query('status') || 'borrowed';
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership) {
    return c.json({ error: 'ဒီ Library ကို ဝင်ရောက်ခွင့် မရှိပါ' }, 403);
  }

  // Staff sees all library loans; regular members see only their own loans
  const whereClause = isStaffRole(membership.role)
    ? eq(loans.libraryId, libId)
    : and(eq(loans.libraryId, libId), eq(loans.memberId, membership.id));

  const rows = await db
    .select({
      id: loans.id,
      bookId: loans.bookId,
      memberId: loans.memberId,
      borrowedAt: loans.borrowedAt,
      dueDate: loans.dueDate,
      returnedAt: loans.returnedAt,
      status: loans.status,
      notes: loans.notes,
      bookTitle: books.title,
      bookAuthor: books.author,
      memberName: libraryMembers.fullName,
      memberPhone: libraryMembers.phone,
      memberCode: libraryMembers.memberCode,
    })
    .from(loans)
    .innerJoin(books, eq(loans.bookId, books.id))
    .innerJoin(libraryMembers, eq(loans.memberId, libraryMembers.id))
    .where(whereClause)
    .orderBy(desc(loans.borrowedAt))
    .all();

  const now = Date.now();
  const enriched = rows.map((r) => {
    const isOverdue = r.status === 'borrowed' && r.dueDate < now;
    return {
      ...r,
      effectiveStatus: isOverdue ? 'overdue' : r.status,
      isOverdue,
    };
  });

  const filtered = enriched.filter((r) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'overdue') return r.isOverdue;
    if (statusFilter === 'borrowed') return r.status === 'borrowed';
    return r.status === statusFilter;
  });

  return c.json({ loans: filtered });
});

// POST /api/libraries/:libId/loans/checkout (Atomic book lending)
loanRoutes.post(
  '/:libId/loans/checkout',
  zValidator('json', checkoutLoanSchema),
  async (c) => {
    const authUser = c.get('user');
    const libId = c.req.param('libId');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const membership = await getActiveMembership(db, libId, authUser.sub);
    if (!membership || !isStaffRole(membership.role)) {
      return c.json({ error: 'စာအုပ်ငှားရမ်းခွင့် မရှိပါ' }, 403);
    }

    // Verify member belongs to this library and is active
    const targetMember = await db
      .select({ id: libraryMembers.id, status: libraryMembers.status })
      .from(libraryMembers)
      .where(
        and(
          eq(libraryMembers.id, body.memberId),
          eq(libraryMembers.libraryId, libId)
        )
      )
      .get();

    if (!targetMember) {
      return c.json({ error: 'Member ကို ရှာမတွေ့ပါ' }, 404);
    }
    if (targetMember.status !== 'active') {
      return c.json({ error: 'ဒီ Member ကို ခေတ္တပိတ်ထား (Suspended) ပါတယ်' }, 400);
    }

    // Step 1: Atomically decrement availableCopies ONLY IF > 0 (Prevents race condition!)
    const decremented = await db
      .update(books)
      .set({
        availableCopies: sql`${books.availableCopies} - 1`,
      })
      .where(
        and(
          eq(books.id, body.bookId),
          eq(books.libraryId, libId),
          gt(books.availableCopies, 0)
        )
      )
      .returning({ id: books.id });

    if (decremented.length === 0) {
      return c.json(
        { error: 'ဒီစာအုပ် လက်ကျန်မရှိတော့ပါ (သို့) ရှာမတွေ့ပါ' },
        409
      );
    }

    const now = Date.now();
    const dueDate = now + body.dueDays * 24 * 60 * 60 * 1000;
    const loanId = crypto.randomUUID();

    try {
      await db.insert(loans).values({
        id: loanId,
        libraryId: libId,
        bookId: body.bookId,
        memberId: body.memberId,
        lentByUserId: authUser.sub,
        borrowedAt: now,
        dueDate,
        returnedAt: null,
        status: 'borrowed',
        notes: body.notes || null,
      });
    } catch (err) {
      // Compensate inventory if insert fails unexpectedly
      await db
        .update(books)
        .set({
          availableCopies: sql`min(${books.totalCopies}, ${books.availableCopies} + 1)`,
        })
        .where(eq(books.id, body.bookId));
      throw err;
    }

    return c.json({ id: loanId, dueDate }, 201);
  }
);

// POST /api/libraries/:libId/loans/:loanId/return (Atomic return — idempotent safe)
loanRoutes.post('/:libId/loans/:loanId/return', async (c) => {
  const authUser = c.get('user');
  const libId = c.req.param('libId');
  const loanId = c.req.param('loanId');
  const db = drizzle(c.env.DB);

  const membership = await getActiveMembership(db, libId, authUser.sub);
  if (!membership || !isStaffRole(membership.role)) {
    return c.json({ error: 'စာအုပ်ပြန်လက်ခံခွင့် မရှိပါ' }, 403);
  }

  const now = Date.now();

  // Atomically transition borrowed/overdue -> returned (prevents double-return bug)
  const returned = await db
    .update(loans)
    .set({
      status: 'returned',
      returnedAt: now,
    })
    .where(
      and(
        eq(loans.id, loanId),
        eq(loans.libraryId, libId),
        inArray(loans.status, ['borrowed', 'overdue'])
      )
    )
    .returning({ bookId: loans.bookId });

  if (returned.length === 0) {
    return c.json({ error: 'ဒီစာအုပ်ကို ပြန်အပ်ပြီးသား ဖြစ်နေပါတယ်' }, 400);
  }

  await db
    .update(books)
    .set({
      availableCopies: sql`min(${books.totalCopies}, ${books.availableCopies} + 1)`,
    })
    .where(eq(books.id, returned[0].bookId));

  return c.json({ returned: true, returnedAt: now });
});

export default loanRoutes;