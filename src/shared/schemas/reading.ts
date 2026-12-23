import { z } from 'zod';

export const readingStatusEnum = z.enum([
  'want_to_read',
  'reading',
  'finished',
  'paused',
]);

export const quickAddReadingSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required').max(200),
  author: z.string().trim().min(1, 'Author / Translator is required').max(120),
  isTranslation: z.boolean().default(false),
  originalTitle: z.string().trim().max(200).optional().or(z.literal('')),
  originalAuthor: z.string().trim().max(120).optional().or(z.literal('')),
  totalPages: z.number().int().min(0).max(50000).default(0),
  category: z.string().trim().max(60).optional().or(z.literal('')),
  isbn: z.string().trim().max(30).optional().or(z.literal('')),
  coverUrl: z.string().trim().max(500).optional().or(z.literal('')),
  libraryId: z.string().trim().optional(),
  status: readingStatusEnum.default('reading'),
  currentPage: z.number().int().min(0).max(50000).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  review: z.string().trim().max(2000).optional().or(z.literal('')),
});

export const trackExistingBookSchema = z.object({
  bookId: z.string().trim().min(1),
  status: readingStatusEnum.default('reading'),
});

export const updateReadingSchema = z.object({
  status: readingStatusEnum.optional(),
  currentPage: z.number().int().min(0).max(50000).optional(),
  totalPages: z.number().int().min(0).max(50000).optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  review: z.string().trim().max(2000).nullable().optional(),
});

export const createNoteSchema = z.object({
  pageNumber: z.number().int().min(0).max(50000).optional(),
  chapter: z.string().trim().max(100).optional().or(z.literal('')),
  note: z.string().trim().min(1, 'မှတ်စု ထည့်သွင်းပါ').max(2000),
});