import { z } from 'zod';

export const emptyToUndef = (v) => (v === '' || v === null ? undefined : v);

export const uuidStr = z.string().uuid();
export const optUuid = z.preprocess(emptyToUndef, z.string().uuid().optional());
export const text = (max) => z.string().trim().max(max).optional();
export const optEnum = (values) => z.preprocess(emptyToUndef, z.enum(values).optional());
export const boolish = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean());
export const optBool = z.preprocess((v) => (v === '' || v == null ? undefined : v === 'true' ? true : v === 'false' ? false : v), z.boolean().optional());
export const optDate = z.preprocess(emptyToUndef, z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date').optional());

export const pagination = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParam = z.object({ id: z.string().uuid() });
