import { z } from "zod";

export const createLabelSchema = z.object({
  name: z.string().trim().min(1).max(32),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const setTaskLabelsSchema = z.object({
  labelIds: z.array(z.string().uuid()).max(20),
  expectedRevision: z.number().int().nonnegative().optional(),
});

export const checklistCreateSchema = z.object({
  text: z.string().trim().min(1).max(240),
  expectedRevision: z.number().int().nonnegative(),
});

export const checklistUpdateSchema = z.object({
  text: z.string().trim().min(1).max(240).optional(),
  completed: z.boolean().optional(),
  expectedRevision: z.number().int().nonnegative(),
}).refine((data) => data.text !== undefined || data.completed !== undefined);

export const checklistDeleteSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
});

export const commentCreateSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  expectedRevision: z.number().int().nonnegative(),
});

export const presenceSchema = z.object({
  clientId: z.string().uuid(),
  cardId: z.string().uuid().nullable(),
  editing: z.boolean(),
});
