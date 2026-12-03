import { z } from 'zod';

export const aiItemSchema = z.object({
  label: z.enum(['confirmed', 'unclear']),
  category: z.string().min(1).max(40),
  quote: z.string().min(1).max(500),
  reason: z.string().min(1).max(400),
});

export const aiResponseSchema = z.object({
  items: z.array(aiItemSchema).max(30),
});

export type AiItem = z.infer<typeof aiItemSchema>;
export type AiResponse = z.infer<typeof aiResponseSchema>;
