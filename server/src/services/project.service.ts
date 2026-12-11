import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";
import { canWriteWorkspaceContent } from "../security/permissions.js";
import { publishBoardChange } from "./realtime.service.js";

interface CreateProjectInput {
  name: string;
  description?: string;
  workspaceId: string;
}

export async function createProject(
  userId: string,
  data: CreateProjectInput
) {
  const name = data.name.trim();

  if (!name) {
    throw new AppError("Project name is required", 400);
  }

  // Check whether the user belongs to this workspace
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: data.workspaceId,
        userId,
      },
    },
  });

  if (!membership) {
    throw new AppError("You are not a member of this workspace", 403);
  }

  if (!canWriteWorkspaceContent(membership.role)) {
    throw new AppError("Viewers cannot create projects", 403);
  }

  const project = await prisma.project.create({
    data: {
      name,
      description: data.description?.trim() || null,
      workspaceId: data.workspaceId,
      lists: {
        create: [
          { name: "To do", position: 0 },
          { name: "In progress", position: 1 },
          { name: "Done", position: 2 },
        ],
      },
    },
  });
  await prisma.boardActivity.create({
    data: {
      projectId: project.id,
      actorId: userId,
      action: "board.created",
      description: `created board “${project.name}”`,
    },
  });
  return project;
}

export async function getWorkspaceProjects(
  userId: string,
  workspaceId: string,
  includeArchived = false,
) {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
  });

  if (!membership) {
    throw new AppError("You are not a member of this workspace", 403);
  }

  return prisma.project.findMany({
    where: { workspaceId, archivedAt: includeArchived ? undefined : null },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateProject(
  userId: string,
  projectId: string,
  data: { name?: string; description?: string | null; archived?: boolean },
) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      workspace: { members: { some: { userId } } },
    },
    select: { id: true, workspaceId: true, name: true, description: true, archivedAt: true },
  });
  if (!project) throw new AppError("Board not found or access denied", 404);
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: project.workspaceId, userId } },
    select: { role: true },
  });
  if (!membership || !canWriteWorkspaceContent(membership.role)) {
    throw new AppError("Viewers cannot change this board", 403);
  }
  if (data.name !== undefined && (!data.name.trim() || data.name.trim().length > 100)) {
    throw new AppError("Board name must be between 1 and 100 characters", 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.project.update({
      where: { id: projectId },
      data: {
        name: data.name?.trim(),
        description: data.description === undefined ? undefined : data.description?.trim() || null,
        archivedAt: data.archived === undefined ? undefined : data.archived ? new Date() : null,
        revision: { increment: 1 },
      },
    });
    const action = data.archived !== undefined && Boolean(project.archivedAt) !== data.archived
      ? data.archived ? "board.archived" : "board.restored"
      : "board.edited";
    await tx.boardActivity.create({
      data: {
        projectId,
        actorId: userId,
        action,
        description: action === "board.edited"
          ? `updated board “${project.name}”`
          : `${data.archived ? "archived" : "restored"} board “${project.name}”`,
      },
    });
    return changed;
  });
  publishBoardChange(projectId);
  return updated;
}

export async function deleteProject(userId: string, projectId: string) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      workspace: { members: { some: { userId } } },
    },
    select: { id: true, workspaceId: true },
  });
  if (!project) throw new AppError("Board not found or access denied", 404);
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: project.workspaceId, userId } },
    select: { role: true },
  });
  if (!membership || !canWriteWorkspaceContent(membership.role)) {
    throw new AppError("Viewers cannot delete this board", 403);
  }
  await prisma.project.delete({ where: { id: projectId } });
}