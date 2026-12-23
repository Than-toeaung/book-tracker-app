import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
} from 'drizzle-orm/sqlite-core';

// 1. Users (Login ဝင်နိုင်သော Account များ)
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  phone: text('phone').unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: integer('created_at').notNull(),
});

// 2. Libraries (ကိုယ်ပိုင်စာအုပ်စင် နှင့် ငှားရမ်းနိုင်သော စာကြည့်တိုက်များ)
export const libraries = sqliteTable(
  'libraries',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    isPersonal: integer('is_personal').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('idx_libraries_owner_personal').on(t.ownerId, t.isPersonal)]
);

// 3. Library Members (Owner မှ Register လုပ်ပေးထားသော Member များ)
export const libraryMembers = sqliteTable(
  'library_members',
  {
    id: text('id').primaryKey(),
    libraryId: text('library_id')
      .notNull()
      .references(() => libraries.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    memberCode: text('member_code'),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    role: text('role').notNull().default('member'), // 'owner' | 'librarian' | 'member'
    status: text('status').notNull().default('active'), // 'active' | 'suspended'
    registeredBy: text('registered_by')
      .notNull()
      .references(() => users.id),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('idx_members_lib_user').on(t.libraryId, t.userId),
    index('idx_members_user_status').on(t.userId, t.status),
    uniqueIndex('uniq_library_member_code').on(t.libraryId, t.memberCode),
  ]
);

// 4. Books (Library တစ်ခုချင်းစီရှိ စာအုပ်စာရင်း)
export const books = sqliteTable(
  'books',
  {
    id: text('id').primaryKey(),
    libraryId: text('library_id')
      .notNull()
      .references(() => libraries.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    author: text('author').notNull(),
    isTranslation: integer('is_translation').notNull().default(0), // 0 = Original, 1 = Translation
    originalTitle: text('original_title'),
    originalAuthor: text('original_author'),
    isbn: text('isbn'),
    category: text('category'),
    coverUrl: text('cover_url'),
    totalPages: integer('total_pages').notNull().default(0),
    totalCopies: integer('total_copies').notNull().default(1),
    availableCopies: integer('available_copies').notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('idx_books_library_created').on(t.libraryId, t.createdAt)]
);

// 5. Reading Records (ဖတ်နေဆဲ / ဖတ်ပြီးသား စာအုပ်မှတ်တမ်း)
export const readingRecords = sqliteTable(
  'reading_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('reading'), // 'want_to_read' | 'reading' | 'finished' | 'paused'
    currentPage: integer('current_page').notNull().default(0),
    totalPages: integer('total_pages').notNull().default(0),
    rating: integer('rating'), // 1 - 5
    review: text('review'),
    startedAt: integer('started_at'),
    finishedAt: integer('finished_at'),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_reading_user_status').on(t.userId, t.status),
    uniqueIndex('uniq_user_book_reading').on(t.userId, t.bookId),
  ]
);

// 6. Reading Notes (စာမျက်နှာအလိုက် Bookmark နှင့် မှတ်စုများ)
export const readingNotes = sqliteTable(
  'reading_notes',
  {
    id: text('id').primaryKey(),
    readingRecordId: text('reading_record_id')
      .notNull()
      .references(() => readingRecords.id, { onDelete: 'cascade' }),
    pageNumber: integer('page_number'),
    chapter: text('chapter'),
    note: text('note').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('idx_reading_notes_record_created').on(
      t.readingRecordId,
      t.createdAt
    ),
  ]
);

// 7. Loans (စာအုပ်ငှားရမ်းမှု မှတ်တမ်း)
export const loans = sqliteTable(
  'loans',
  {
    id: text('id').primaryKey(),
    libraryId: text('library_id')
      .notNull()
      .references(() => libraries.id, { onDelete: 'cascade' }),
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'restrict' }),
    memberId: text('member_id')
      .notNull()
      .references(() => libraryMembers.id, { onDelete: 'restrict' }),
    lentByUserId: text('lent_by_user_id')
      .notNull()
      .references(() => users.id),
    borrowedAt: integer('borrowed_at').notNull(),
    dueDate: integer('due_date').notNull(),
    returnedAt: integer('returned_at'),
    status: text('status').notNull().default('borrowed'), // 'borrowed' | 'returned' | 'overdue' | 'lost'
    notes: text('notes'),
  },
  (t) => [
    index('idx_loans_library_status').on(t.libraryId, t.status),
    index('idx_loans_member').on(t.memberId),
    index('idx_loans_book').on(t.bookId),
  ]
);