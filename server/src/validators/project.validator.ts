import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  workspaceId: z.string().uuid(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  archived: z.boolean().optional(),
});

export const createListSchema = z.object({
  name: z.string().trim().min(1).max(80),
  position: z.number().int().nonnegative().optional(),
});

export const updateListSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  position: z.number().int().nonnegative().optional(),
  archived: z.boolean().optional(),
});
