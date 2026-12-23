// International-standard Myanmar text normalizer & relevance scorer for search.
// Does NOT modify stored display text — used strictly for matching & ranking.

const INVISIBLE_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;

// High-confidence Zawgyi-only markers (avoids false positives on standard Unicode)
const ZAWGYI_EXCLUSIVE_RE =
  /[\u1033\u1034\u105A\u106A\u106B\u107E-\u1084\u108A\u108E-\u1090\u1094\u1095]|\u1039(?![\u1000-\u1021])/;

// Canonical rank order for Myanmar combining marks (keeps \u1039 virama untouched so kinzi/stacks stay intact)
const COMBINING_RANK: Record<number, number> = {
  0x103b: 10, // medial ya (ျ)
  0x103c: 11, // medial ra (ြ)
  0x103d: 12, // medial wa (ွ)
  0x103e: 13, // medial ha (ှ)
  0x1031: 20, // vowel e (ေ)
  0x102d: 30, // vowel i (ိ)
  0x102e: 31, // vowel ii (ီ)
  0x102f: 32, // vowel u (ု)
  0x1030: 33, // vowel uu (ူ)
  0x1032: 35, // vowel ai (ဲ)
  0x102b: 40, // tall aa (ါ)
  0x102c: 40, // aa (ာ)
  0x1036: 50, // anusvara (ံ)
  0x1037: 60, // dot below (့)
  0x103a: 70, // asat (်)
  0x1038: 80, // visarga (း)
};

function convertZawgyiBasic(input: string): string {
  if (!ZAWGYI_EXCLUSIVE_RE.test(input)) return input;

  // Order matters: remap Zawgyi medial ya (\u103A) BEFORE converting Zawgyi asat (\u1039 -> \u103A)
  return input
    .replace(/\u103A/g, '\u103B')
    .replace(/\u1039/g, '\u103A')
    .replace(/\u1033/g, '\u102F')
    .replace(/\u1034/g, '\u1030')
    .replace(/\u105A/g, '\u102B\u103A')
    .replace(/\u106A/g, '\u1009')
    .replace(/\u106B/g, '\u100A')
    .replace(/[\u107E-\u1084]/g, '\u103C')
    .replace(/\u108A/g, '\u103D\u103E')
    .replace(/\u108E/g, '\u102D\u1036')
    .replace(/\u108F/g, '\u1014')
    .replace(/\u1090/g, '\u101B')
    .replace(/[\u1094\u1095]/g, '\u1037');
}

function reorderVisualPreBase(input: string): string {
  let s = input;

  // Multi-pass handles consecutive visual syllables like "ေမေမ" -> "မေမေ" and "ကမ်းေခြ" -> "ကမ်းခြေ"
  for (let pass = 0; pass < 6; pass++) {
    const next = s
      // Move misplaced pre-base vowel E (ေ) & optional medial Ra (ြ) after base consonant + medials
      .replace(
        /(^|[^\u1000-\u1021\u103B-\u103F])(\u1031)(\u103C)?([\u1000-\u1021])([\u103B-\u103E]*)/g,
        '$1$4$3$5$2'
      )
      // Move standalone visual medial Ra (ြ) placed before a consonant (e.g. "ြက" -> "ကြ")
      .replace(
        /(^|[^\u1000-\u1021\u103B-\u103F])(\u103C)([\u1000-\u1021])/g,
        '$1$3$2'
      );
    if (next === s) break;
    s = next;
  }

  return s;
}

function sortCombiningMarks(input: string): string {
  return input.replace(/[\u102B-\u1038\u103A-\u103E]+/g, (cluster) => {
    if (cluster.length <= 1) return cluster;
    return Array.from(cluster)
      .sort(
        (a, b) =>
          (COMBINING_RANK[a.charCodeAt(0)] ?? 99) -
          (COMBINING_RANK[b.charCodeAt(0)] ?? 99)
      )
      .join('');
  });
}

export type SearchKeys = {
  /** Normalized canonical text with spaces preserved */
  normalized: string;
  /** Space-collapsed key (Myanmar has no spaces between words) */
  compact: string;
  /** Loose fallback key (also ignores dot below \u1037 for forgotten tone marks) */
  loose: string;
};

export function normalizeMyanmarSearchText(raw: string | null | undefined): string {
  if (!raw) return '';

  let s = raw.normalize('NFC');
  s = s.replace(INVISIBLE_CHARS_RE, '');
  s = convertZawgyiBasic(s);

  // Reorder visual pre-base vowels (ေ / ြ) typed before consonant
  s = reorderVisualPreBase(s);

  // Canonicalize common Myanmar visually identical codepoint variants
  s = s
    .replace(/\u1025\u102E/g, '\u1026') // ဦ -> ဦ
    .replace(/\u1025(?=[\u103A\u1039\u102B\u102C])/g, '\u1009') // အကျဥ်း / ပဥ္စလက် / ဥာဏ် -> ဉ
    .replace(/\u102B/g, '\u102C') // tall aa (ါ) -> aa (ာ)
    // Digit zero (၀) typed in place of letter wa (ဝ) next to Myanmar letters
    .replace(/([\u1000-\u103F])\u1040/g, '$1\u101D')
    .replace(/\u1040([\u1000-\u103F])/g, '\u101D$1');

  // Sort diacritics into canonical order (e.g. နှင့် == နှင့်, ပေျာက် == ပျောက်, ဆုိ == ဆို)
  s = sortCombiningMarks(s);

  // Collapse accidentally repeated identical vowels/diacritics (e.g. ဖီလိိုဆိုဖီ -> ဖီလိုဆိုဖီ)
  s = s.replace(/([\u102B-\u1038\u103A-\u103E])\1+/g, '$1');

  // Normalize casing, Myanmar/English punctuation, and whitespace
  s = s
    .toLowerCase()
    .replace(/[\u104A\u104B.,/#!$%^&*;:{}=\-_`~()"'‘’“”|[\]\\<>?+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

export function buildSearchKeys(raw: string | null | undefined): SearchKeys {
  const normalized = normalizeMyanmarSearchText(raw);
  const compact = normalized.replace(/\s+/g, '');
  const loose = compact.replace(/\u1037/g, ''); // ignore dot below (့) as fallback
  return { normalized, compact, loose };
}

export type SearchableBook = {
  title: string;
  author: string;
  originalTitle?: string | null;
  originalAuthor?: string | null;
  category?: string | null;
  isbn?: string | null;
};

function scoreField(field: SearchKeys, q: SearchKeys, weight: number): number {
  if (!q.compact || !field.compact) return 0;

  if (field.normalized === q.normalized || field.compact === q.compact) {
    return weight + 40;
  }
  if (field.normalized.startsWith(q.normalized) || field.compact.startsWith(q.compact)) {
    return weight + 25;
  }
  if (field.normalized.includes(q.normalized)) {
    return weight + 15;
  }
  if (field.compact.includes(q.compact)) {
    return weight + 10;
  }
  if (q.loose && field.loose.includes(q.loose)) {
    return Math.max(10, weight - 15);
  }
  return 0;
}

export function scoreBookMatch(book: SearchableBook, rawQuery: string): number {
  const q = buildSearchKeys(rawQuery);
  if (!q.compact) return 1;

  const titleKeys = buildSearchKeys(book.title);
  const authorKeys = buildSearchKeys(book.author);
  const origTitleKeys = buildSearchKeys(book.originalTitle);
  const origAuthorKeys = buildSearchKeys(book.originalAuthor);
  const categoryKeys = buildSearchKeys(book.category);
  const isbnKeys = buildSearchKeys(book.isbn);

  // Full query match score (highest priority)
  let score = Math.max(
    scoreField(titleKeys, q, 100),
    scoreField(isbnKeys, q, 95),
    scoreField(origTitleKeys, q, 90),
    scoreField(authorKeys, q, 85),
    scoreField(origAuthorKeys, q, 80),
    scoreField(categoryKeys, q, 40)
  );

  // Multi-token AND match across combined fields (e.g. "ဒီနိုဗို murakami" or "haruki kafka")
  const tokens = q.normalized.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const combinedCompact = [
      titleKeys.compact,
      authorKeys.compact,
      origTitleKeys.compact,
      origAuthorKeys.compact,
      categoryKeys.compact,
      isbnKeys.compact,
    ].join(' ');
    const combinedLoose = combinedCompact.replace(/\u1037/g, '');

    const allStrict = tokens.every((t) => combinedCompact.includes(t));
    if (allStrict) {
      score = Math.max(score, 65);
    } else {
      const allLoose = tokens.every((t) =>
        combinedLoose.includes(t.replace(/\u1037/g, ''))
      );
      if (allLoose) {
        score = Math.max(score, 45);
      }
    }
  }

  return score;
}

export function rankBooksBySearch<T extends SearchableBook>(
  items: T[],
  rawQuery: string | undefined
): T[] {
  const trimmed = rawQuery?.trim();
  if (!trimmed) return items;

  const scored: { item: T; score: number; index: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    const score = scoreBookMatch(items[i], trimmed);
    if (score > 0) {
      scored.push({ item: items[i], score, index: i });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((s) => s.item);
}