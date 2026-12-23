import { z } from 'zod';

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username အနည်းဆုံး ၃ လုံး ရှိရပါမယ်')
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'အင်္ဂလိပ်အက္ခရာ၊ ဂဏန်းနှင့် _ သာ သုံးနိုင်ပါတယ်'),
  displayName: z.string().trim().min(2, 'နာမည်ထည့်သွင်းပါ').max(50),
  phone: z.string().trim().min(6).max(20).optional().or(z.literal('')),
  password: z.string().min(6, 'Password အနည်းဆုံး ၆ လုံး ရှိရပါမယ်').max(100),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username ထည့်သွင်းပါ'),
  password: z.string().min(1, 'Password ထည့်သွင်းပါ'),
});