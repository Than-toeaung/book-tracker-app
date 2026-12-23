import { z } from 'zod';

export const createLibrarySchema = z.object({
  name: z.string().trim().min(2, 'Library နာမည် အနည်းဆုံး ၂ လုံး ရှိရပါမယ်').max(100),
  description: z.string().trim().max(300).optional().or(z.literal('')),
});

export const createMemberSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Member နာမည် ထည့်သွင်းပါ').max(80),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    memberCode: z.string().trim().max(30).optional().or(z.literal('')),
    role: z.enum(['member', 'librarian']).default('member'),
    createLoginAccount: z.boolean().default(false),
    username: z.string().trim().max(30).optional().or(z.literal('')),
    password: z.string().max(100).optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.createLoginAccount) {
      if (!data.username || data.username.length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['username'],
          message: 'Login Username အနည်းဆုံး ၃ လုံး ထည့်သွင်းပါ',
        });
      } else if (!/^[a-zA-Z0-9_]+$/.test(data.username)) {
        ctx.addIssue({
          code: 'custom',
          path: ['username'],
          message: 'Username တွင် အင်္ဂလိပ်အက္ခရာ၊ ဂဏန်းနှင့် _ သာ သုံးနိုင်ပါတယ်',
        });
      }
      if (!data.password || data.password.length < 6) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: 'Login Password အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ',
        });
      }
    }
  });

export const updateMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  role: z.enum(['member', 'librarian']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export const createLibraryBookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required').max(200),
  author: z.string().trim().min(1, 'Author / Translator is required').max(120),
  isTranslation: z.boolean().default(false),
  originalTitle: z.string().trim().max(200).optional().or(z.literal('')),
  originalAuthor: z.string().trim().max(120).optional().or(z.literal('')),
  isbn: z.string().trim().max(30).optional().or(z.literal('')),
  category: z.string().trim().max(60).optional().or(z.literal('')),
  totalPages: z.number().int().min(0).max(50000).default(0),
  totalCopies: z.number().int().min(1, 'At least 1 copy is required').max(1000).default(1),
});

export const checkoutLoanSchema = z.object({
  bookId: z.string().trim().min(1, 'စာအုပ် ရွေးချယ်ပါ'),
  memberId: z.string().trim().min(1, 'ငှားယူမည့် Member ရွေးချယ်ပါ'),
  dueDays: z.number().int().min(1).max(365).default(14),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const updateLibraryBookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required').max(200).optional(),
  author: z.string().trim().min(1, 'Author / Translator is required').max(120).optional(),
  isTranslation: z.boolean().optional(),
  originalTitle: z.string().trim().max(200).nullable().optional(),
  originalAuthor: z.string().trim().max(120).nullable().optional(),
  isbn: z.string().trim().max(30).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  totalPages: z.number().int().min(0).max(50000).optional(),
  totalCopies: z.number().int().min(1, 'At least 1 copy is required').max(1000).optional(),
});