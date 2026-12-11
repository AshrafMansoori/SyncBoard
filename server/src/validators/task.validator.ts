import { z } from "zod";

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).optional(),
  projectId: z.string().uuid(),
  listId: z.string().min(1).max(100).optional(),
  position: z.number().int().nonnegative().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  expectedRevision: z.number().int().nonnegative().optional(),
});

export const moveTaskSchema = z.object({
  listId: z.string().min(1).max(100),
  position: z.number().int().nonnegative(),
  expectedRevision: z.number().int().nonnegative().optional(),
});

export const archiveTaskSchema = z.object({
  archived: z.boolean(),
  expectedRevision: z.number().int().nonnegative().optional(),
});

export const deleteTaskSchema = z.object({
  expectedRevision: z.number().int().nonnegative().optional(),
});
