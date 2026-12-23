import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const TARGET_USERNAME = 'shinthant';
const TARGET_LIBRARY_NAME = 'Home Library';
const BATCH_SIZE = 40;

const args = process.argv.slice(2);
const isLocal = args.includes('--local');
const csvPath = args.find((a) => !a.startsWith('--'));

if (!csvPath) {
  console.error('Usage: node scripts/import-books.mjs "/path/to/file.csv" [--local]');
  process.exit(1);
}

// 1. Read D1 Database UUID automatically from cloudflare.config.ts
function getDatabaseId() {
  const cfgPath = path.resolve('cloudflare.config.ts');
  if (!fs.existsSync(cfgPath)) {
    throw new Error('cloudflare.config.ts not found in current directory.');
  }
  const content = fs.readFileSync(cfgPath, 'utf8');
  const match = content.match(/id:\s*['"]([0-9a-f-]{36})['"]/i);
  if (!match) {
    throw new Error('Could not find D1 database UUID in cloudflare.config.ts');
  }
  return match[1];
}

// 2. RFC-4180 CSV Parser (handles quoted commas, escaped quotes, CRLF, UTF-8 BOM)
function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

function sqlStr(val) {
  if (val === null || val === undefined || val === '') return 'NULL';
  return `'${String(val).replace(/\0/g, '').replace(/'/g, "''")}'`;
}

function parseCfJson(stdout) {
  const start = stdout.search(/[\[{]/);
  if (start === -1) return [];
  const parsed = JSON.parse(stdout.slice(start));
  if (Array.isArray(parsed)) return parsed[0]?.results ?? parsed;
  if (Array.isArray(parsed.result)) return parsed.result[0]?.results ?? [];
  if (Array.isArray(parsed.results)) return parsed.results;
  return [];
}

function runD1(dbId, sql) {
  const cmdArgs = isLocal
    ? ['cf', 'd1', 'raw', dbId, '--sql', sql, '--local']
    : ['cf', 'd1', 'query', dbId, '--sql', sql];

  const stdout = execFileSync('npx', cmdArgs, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  return parseCfJson(stdout);
}

async function main() {
  const dbId = getDatabaseId();
  console.log(`Target D1 (${isLocal ? 'LOCAL' : 'REMOTE'}): ${dbId}`);

  // 3. Parse CSV rows
  const rawCsv = fs.readFileSync(path.resolve(csvPath), 'utf8');
  const rows = parseCsv(rawCsv);
  const dataRows = rows.slice(1); // Skip header: #,title,author,is_translation,original_title,original_author

  const parsedBooks = [];
  const skippedRows = [];

  for (const r of dataRows) {
    const rowNum = r[0] || '?';
    const title = (r[1] || '').trim();
    const author = (r[2] || '').trim();
    const isTranslation = (r[3] || '').trim().toUpperCase() === 'TRUE';
    const originalTitle = isTranslation ? (r[4] || '').trim() || null : null;
    const originalAuthor = isTranslation ? (r[5] || '').trim() || null : null;

    if (!title) {
      if (author || originalTitle || originalAuthor) {
        skippedRows.push(`Row #${rowNum} (missing title, author="${author}")`);
      }
      continue;
    }

    parsedBooks.push({
      title,
      author: author || 'Unknown',
      isTranslation: isTranslation ? 1 : 0,
      originalTitle,
      originalAuthor,
    });
  }

  console.log(`Parsed ${parsedBooks.length} valid books from CSV.`);
  if (skippedRows.length) {
    console.log(`Skipped incomplete rows:\n  - ${skippedRows.join('\n  - ')}`);
  }

  // 4. Find user 'shinthant'
  const userRows = runD1(
    dbId,
    `SELECT id, username, display_name FROM users WHERE LOWER(username) = ${sqlStr(TARGET_USERNAME.toLowerCase())} LIMIT 1;`
  );

  if (!userRows.length) {
    console.error(`Error: User "${TARGET_USERNAME}" not found in D1. Please register "${TARGET_USERNAME}" in the app first.`);
    process.exit(1);
  }
  const user = userRows[0];
  console.log(`Found user: ${user.display_name} (@${user.username})`);

  // 5. Find or create 'Home Library' for shinthant
  let libRows = runD1(
    dbId,
    `SELECT id, name FROM libraries WHERE owner_id = ${sqlStr(user.id)} AND LOWER(name) = ${sqlStr(TARGET_LIBRARY_NAME.toLowerCase())} LIMIT 1;`
  );

  let libraryId;
  if (libRows.length) {
    libraryId = libRows[0].id;
    console.log(`Found existing library: "${libRows[0].name}" (${libraryId})`);
  } else {
    libraryId = crypto.randomUUID();
    const memberId = crypto.randomUUID();
    const now = Date.now();
    runD1(
      dbId,
      `INSERT INTO libraries (id, owner_id, name, description, is_personal, created_at)
       VALUES (${sqlStr(libraryId)}, ${sqlStr(user.id)}, ${sqlStr(TARGET_LIBRARY_NAME)}, 'Personal & Family Book Collection', 0, ${now});
       INSERT INTO library_members (id, library_id, user_id, member_code, full_name, phone, role, status, registered_by, created_at)
       VALUES (${sqlStr(memberId)}, ${sqlStr(libraryId)}, ${sqlStr(user.id)}, NULL, ${sqlStr(user.display_name)}, NULL, 'owner', 'active', ${sqlStr(user.id)}, ${now});`
    );
    console.log(`Created new library: "${TARGET_LIBRARY_NAME}" (${libraryId})`);
  }

  // 6. Check existing books to avoid duplicates if script is re-run
  const existingBooks = runD1(
    dbId,
    `SELECT title, author FROM books WHERE library_id = ${sqlStr(libraryId)};`
  );
  const existingSet = new Set(
    existingBooks.map((b) => `${b.title}|||${b.author}`)
  );

  const toInsert = parsedBooks.filter(
    (b) => !existingSet.has(`${b.title}|||${b.author}`)
  );

  console.log(
    `Already in library: ${existingBooks.length} | New books to insert: ${toInsert.length}`
  );

  if (toInsert.length === 0) {
    console.log('Nothing new to import. Done!');
    return;
  }

  // 7. Insert in batches of 40 (preserves CSV order #1 -> #607 when sorted by created_at DESC)
  const baseTime = Date.now();
  const totalBatches = Math.ceil(toInsert.length / BATCH_SIZE);

  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    const chunk = toInsert.slice(i, i + BATCH_SIZE);
    const batchNo = Math.floor(i / BATCH_SIZE) + 1;

    const valuesSql = chunk
      .map((b, idx) => {
        const globalIdx = i + idx;
        const createdAt = baseTime + (toInsert.length - globalIdx);
        return `(${sqlStr(crypto.randomUUID())}, ${sqlStr(libraryId)}, ${sqlStr(b.title)}, ${sqlStr(b.author)}, ${b.isTranslation}, ${sqlStr(b.originalTitle)}, ${sqlStr(b.originalAuthor)}, NULL, NULL, NULL, 0, 1, 1, ${createdAt})`;
      })
      .join(',\n');

    const sql = `INSERT INTO books (id, library_id, title, author, is_translation, original_title, original_author, isbn, category, cover_url, total_pages, total_copies, available_copies, created_at) VALUES\n${valuesSql};`;

    runD1(dbId, sql);
    console.log(`Batch ${batchNo}/${totalBatches} inserted (${Math.min(i + BATCH_SIZE, toInsert.length)}/${toInsert.length})`);
  }

  console.log(`\nSuccess! Imported ${toInsert.length} books into "${TARGET_LIBRARY_NAME}" for @${TARGET_USERNAME}.`);
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});