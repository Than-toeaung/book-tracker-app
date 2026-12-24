# Thabyay Nyo (`သပြေညို`)

A mobile-first personal reading tracker and multi-tenant mini-library lending app built on the **Cloudflare Workers + D1** stack. Designed with a senior-friendly **maroon liquid-glass UI**, **100% English interface**, and an international-standard **Myanmar Unicode search engine**.

- **Live App:** https://book-tracker-app.thantoeaung734.workers.dev
- **Database:** Cloudflare D1 (SQLite) + Drizzle ORM
- **Deployment:** Cloudflare Workers with Static Assets (`cf` CLI v1.3+) & GitHub Actions CI/CD

---

## Features

### Personal Reading Tracker (`My Shelf`)
- Track books across **Reading**, **Finished**, **Want to Read**, and **Paused** statuses.
- Switch between two shelf layouts: **List View** (detailed progress & quick actions) and **Shelf View** (2-column cover grid).
- Quick page controls (`+10 Pages`, `-10 p`, `+10 p`, `+25 p`, or direct page entry) with auto-completion when reaching the final page.
- Star ratings (1–5), personal reviews, and page-specific bookmarks/notes.
- Full support for translated books (`isTranslation`, `originalTitle`, `originalAuthor`).

### Multi-Tenant Libraries & Lending (`Libraries`)
- Create and manage multiple shared libraries alongside each user's auto-created **My Personal Shelf**.
- **Hybrid Member Registration:** Register offline/managed members (name, phone, member code) or optionally create an app login account atomically for the member.
- Full book inventory management with **Add**, **Edit**, and safe **2-step Delete** (protects books with lending history and prevents lowering `totalCopies` below currently borrowed copies).
- **Atomic Lending System:** Race-condition-safe checkout (`WHERE available_copies > 0`), idempotent return handling, borrower tracking, and automatic **Overdue** detection.
- One-tap **Track Reading** from any library book directly into your personal reading shelf.

### Myanmar Unicode Search Engine (`src/shared/utils/myanmarSearch.ts`)
Zero-dependency, pure TypeScript normalizer and relevance scorer supporting:
- Visual pre-base vowel reordering (`ေ` / `ြ`, e.g. `ေလ` → `လေ`, `ကမ်းေခြ` → `ကမ်းခြေ`, `ေမေမ` → `မေမေ`)
- Canonical diacritic rank sorting (`နှင့်` == `နှင့်`, `ပေျာက်` == `ပျောက်`, `ဆုိ` == `ဆို`)
- Codepoint variant folding (`ဦး` ↔ `ဦး`, `ဥ်` ↔ `ဉ်`, `ါ` ↔ `ာ`, `၀` ↔ `ဝ`)
- Zero-width character stripping (`U+200B`, etc.) & duplicate vowel collapsing (`ဖီလိိုဆိုဖီ` → `ဖီလိုဆိုဖီ`)
- Basic Zawgyi-to-Unicode compatibility mapping
- Space-insensitive matching, dot-below (`့`) loose fallback, and multi-token AND search across Myanmar & English fields (e.g. `ဒီနိုဗို murakami`)

### Senior-Friendly Liquid Glass UI
- High-contrast frosted maroon glass aesthetic (`#6E1E2B` theme) tuned for readability.
- **Large Text Toggle (`A` / `A+`)** persisted in `localStorage`.
- `48px+` touch targets, icon + text labels, bottom sheet drawers, tactile spring press animations, toast notifications, and `prefers-reduced-motion` support.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React, Vite, TypeScript, Tailwind CSS v4, Lucide Icons, TanStack Query |
| Typography | `Playfair Display` (brand), `Plus Jakarta Sans` (UI) |
| Backend | Hono, Zod, `@hono/zod-validator` |
| Database | Cloudflare D1 (SQLite) + Drizzle ORM |
| Auth | Stateless HS256 JWT (`hono/jwt`) + Web Crypto PBKDF2-SHA256 |
| Runtime / CLI | Cloudflare Workers (`@cloudflare/vite-plugin` v2, `cloudflare.config.ts`, `cf` CLI) |
| Future Mobile | PWA → Capacitor Android APK/AAB (CORS already allows `capacitor://localhost`) |

---

## Project Structure

```text
book-tracker-app/
├── .github/workflows/deploy.yml       # Automated typecheck, build, D1 migrate & deploy
├── drizzle/                           # Drizzle SQL migrations for D1
├── scripts/
│   └── import-books.mjs               # RFC-4180 CSV bulk importer (local or remote D1)
├── src/
│   ├── shared/
│   │   ├── schemas/                   # Zod schemas (auth, reading, library)
│   │   └── utils/myanmarSearch.ts     # Shared Myanmar Unicode search & ranking engine
│   ├── server/
│   │   ├── db/schema.ts               # Drizzle SQLite schema & composite indexes
│   │   ├── middleware/auth.ts         # Bearer JWT auth middleware
│   │   ├── utils/crypto.ts            # PBKDF2-SHA256 password hashing (Web Crypto)
│   │   ├── utils/libraryAuth.ts       # Active membership & staff RBAC helpers
│   │   ├── routes/                    # auth.ts, reading.ts, libraries.ts, loans.ts
│   │   ├── types.ts
│   │   └── index.ts                   # Hono entrypoint (/api/*)
│   └── client/
│       ├── components/
│       │   ├── ui/GlassPrimitives.tsx # BottomSheet, ToastBanner, BookCover, TranslationFields
│       │   ├── ReadingTracker.tsx     # Personal Shelf (List & Shelf Grid views)
│       │   └── LibraryManager.tsx     # Libraries, Books, Members & Loans UI
│       ├── lib/api.ts                 # Fetch wrapper with Bearer token & Zod error extraction
│       ├── App.tsx                    # App shell, Auth UI, A+ toggle, Floating nav
│       ├── index.css                  # Liquid Glass maroon design tokens & animations
│       └── main.tsx                   # TanStack Query D1-optimized defaults
├── cloudflare.config.ts               # Cloudflare Workers + D1 + Secret bindings
├── drizzle.config.ts
├── vite.config.ts
├── tsconfig.json
└── package.json
```

---

## Local Development

### Prerequisites
- Node.js v20+ (v22 recommended)
- Cloudflare account & `cf` CLI logged in

### Setup
```bash
npm install
npm install-scripts approve workerd   # if prompted by npm for workerd postinstall
```

Create `.dev.vars` (gitignored) for local JWT signing:
```env
JWT_SECRET=replace-with-a-random-32-char-local-secret
```

Generate types, apply local D1 migrations, and start the dev server:
```bash
npm run cf-typegen
npm run db:migrate:local
npm run dev
```

Verify health endpoint: `http://localhost:5173/api/health` → `{"status":"ok","db":true}`.

---

## Common Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite + Cloudflare Worker local dev server |
| `npx tsc --noEmit` | Strict TypeScript check across client, server & shared |
| `npm run build` | Build Worker & static assets via `cf build` |
| `npm run deploy` | Build and deploy to Cloudflare Workers (`cf deploy --prebuilt`) |
| `npm run db:generate` | Generate Drizzle SQL migration after editing `src/server/db/schema.ts` |
| `npm run db:migrate:local` | Apply migrations to local `.cloudflare/state` D1 |
| `npm run db:migrate:remote` | Apply migrations to production remote D1 |
| `npm run cf-typegen` | Regenerate `.cloudflare/types/index.d.ts` from `cloudflare.config.ts` |

---

## Bulk CSV Import

`scripts/import-books.mjs` imports books from a CSV with columns:
`#,title,author,is_translation,original_title,original_author`

```bash
# Import into production D1
node scripts/import-books.mjs "/path/to/books.csv"

# Import into local dev D1
node scripts/import-books.mjs "/path/to/books.csv" --local
```

Features: RFC-4180 parser (handles quoted commas & UTF-8 BOM), skips blank/title-less rows, defaults empty author to `Unknown`, deduplicates by `title|||author`, and inserts in batches of 40 while preserving CSV ordering.

---

## Cloudflare D1 Free-Tier Optimization

Designed to stay far within Cloudflare D1 Free Plan daily limits (**5M rows read / 100k rows written**):
- **Composite indexes** match hot queries with zero redundant single-column indexes:
  - `idx_books_library_created(library_id, created_at)` — achieves `Rows read/returned = 1`
  - `idx_members_lib_user(library_id, user_id)` & `idx_members_user_status(user_id, status)`
  - `idx_libraries_owner_personal(owner_id, is_personal)`
  - `idx_reading_notes_record_created(reading_record_id, created_at)`
  - `idx_loans_library_status(library_id, status)`, `idx_loans_member(member_id)`, `idx_loans_book(book_id)`
- **Stateless JWT auth** (0 D1 reads per authenticated request).
- **Client-side catalog search & filtering** over cached TanStack Query entries (`staleTime: 5 min`, `refetchOnWindowFocus: false`) — **0 D1 reads per search keystroke or tab switch**.
- **Lightweight `/api/libraries/:libId/dashboard`** returns aggregate counts only (available/total copy stats derive from the shared `['lib-books', libId]` cache).
- **Client-side rendering slice** (`40` books per batch) for smooth 60fps mobile WebView scrolling.

---

## GitHub Actions CI/CD

Pushes to `main` automatically run `.github/workflows/deploy.yml`:
1. `npm ci`
2. `npx tsc --noEmit`
3. `npx cf build`
4. `npm run db:migrate:remote`
5. `npx cf deploy --prebuilt`

Required GitHub repository secrets (**Settings → Secrets and variables → Actions**):
- `CLOUDFLARE_API_TOKEN` (`Workers Scripts: Edit` + `D1: Edit` permissions)
- `CLOUDFLARE_ACCOUNT_ID`

> The Worker `JWT_SECRET` binding is declared via `bindings.secret()` in `cloudflare.config.ts` and preserved across deployments. Set it initially via `cf deploy --prebuilt --secrets-file .env.prod`.

---

## API Overview

- **Health:** `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Reading:** `GET /api/reading`, `POST /api/reading/quick-add`, `POST /api/reading/track`, `PATCH /api/reading/:id`, `DELETE /api/reading/:id`, `GET|POST /api/reading/:id/notes`, `DELETE /api/reading/:id/notes/:noteId`
- **Libraries:** `GET|POST /api/libraries`, `GET /api/libraries/:libId/dashboard`
- **Members:** `GET|POST /api/libraries/:libId/members`, `PATCH /api/libraries/:libId/members/:memberId`
- **Books:** `GET|POST /api/libraries/:libId/books`, `PATCH|DELETE /api/libraries/:libId/books/:bookId`
- **Loans:** `GET /api/libraries/:libId/loans`, `POST /api/libraries/:libId/loans/checkout`, `POST /api/libraries/:libId/loans/:loanId/return`

---

## Roadmap
- [x] Phase 1: Foundation (Workers + D1 + Drizzle + Hono + JWT Auth)
- [x] Phase 2: Personal Reading Tracker (Progress, Ratings, Reviews, Notes)
- [x] Phase 3: Multi-tenant Libraries, Hybrid Members, Atomic Lending, Translations & Myanmar Search
- [x] Phase 4A: Senior-friendly Maroon Liquid Glass Web UI & D1 Free-Tier Optimization
- [ ] Phase 4B: PWA manifest/offline caching, Cloudflare R2 book covers, `setQueryData` delta caching
- [ ] Phase 5: Capacitor Android APK/AAB packaging + ISBN barcode scanner