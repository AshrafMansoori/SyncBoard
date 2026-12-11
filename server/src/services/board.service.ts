import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";
import { canWriteWorkspaceContent } from "../security/permissions.js";
import { publishBoardChange } from "./realtime.service.js";

async function getProjectAccess(userId: string, projectId: string) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      workspace: { members: { some: { userId } } },
    },
    select: { id: true, workspaceId: true, archivedAt: true },
  });

  if (!project) {
    throw new AppError("Board not found or access denied", 404);
  }

  return project;
}

async function requireWriteAccess(userId: string, projectId: string) {
  const project = await getProjectAccess(userId, projectId);
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: project.workspaceId,
        userId,
      },
    },
    select: { role: true },
  });

  if (!membership || !canWriteWorkspaceContent(membership.role)) {
    throw new AppError("Viewers cannot change this board", 403);
  }
  if (project.archivedAt) {
    throw new AppError("Restore this archived board before changing it", 409);
  }

  return project;
}

export async function getProjectBoard(
  userId: string,
  projectId: string,
  includeArchived = false,
) {
  const projectAccess = await getProjectAccess(userId, projectId);
  const membership = await prisma.workspaceMember.findUniqueOrThrow({
    where: {
      workspaceId_userId: {
        workspaceId: projectAccess.workspaceId,
        userId,
      },
    },
    select: { role: true },
  });
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      lists: {
        where: { archivedAt: includeArchived ? undefined : null },
        orderBy: { position: "asc" },
        include: {
          tasks: {
            where: { archivedAt: includeArchived ? undefined : null },
            orderBy: [{ position: "asc" }, { id: "asc" }],
            include: {
              assignee: { select: { id: true, name: true, email: true } },
              labels: { include: { label: true } },
              checklistItems: {
                orderBy: [{ position: "asc" }, { id: "asc" }],
              },
            },
          },
        },
      },
    },
  });
  return { ...project, currentRole: membership.role };
}

export async function createBoardList(
  userId: string,
  projectId: string,
  rawName: string,
  requestedPosition?: number,
) {
  const name = rawName.trim();
  if (!name || name.length > 80) {
    throw new AppError("List name must be between 1 and 80 characters", 400);
  }
  if (
    requestedPosition !== undefined &&
    (!Number.isInteger(requestedPosition) || requestedPosition < 0)
  ) {
    throw new AppError("List position must be a non-negative integer", 400);
  }
  await requireWriteAccess(userId, projectId);

  const list = await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: projectId },
      data: { revision: { increment: 1 } },
    });
    const activeLists = await tx.boardList.findMany({
      where: { projectId, archivedAt: null },
      orderBy: [{ position: "asc" }, { id: "asc" }],
    });
    const position = Math.min(requestedPosition ?? activeLists.length, activeLists.length);
    const created = await tx.boardList.create({
      data: { projectId, name, position: activeLists.length },
    });
    await tx.boardActivity.create({
      data: {
        projectId,
        actorId: userId,
        targetType: "list",
        targetId: created.id,
        action: "list.created",
        description: `created list “${created.name}”`,
        beforeState: {
          created: true,
          id: created.id,
          name: created.name,
          position: created.position,
          archivedAt: null,
        },
        undoable: true,
      },
    });
    activeLists.splice(position, 0, created);
    for (const [index, item] of activeLists.entries()) {
      if (item.position !== index) {
        await tx.boardList.update({ where: { id: item.id }, data: { position: index } });
      }
    }
    return created;
  });
  publishBoardChange(projectId);
  return list;
}

export async function updateBoardList(
  userId: string,
  projectId: string,
  listId: string,
  data: { name?: string; position?: number; archived?: boolean },
) {
  await requireWriteAccess(userId, projectId);
  if (data.name !== undefined && (!data.name.trim() || data.name.trim().length > 80)) {
    throw new AppError("List name must be between 1 and 80 characters", 400);
  }
  if (data.position !== undefined && (!Number.isInteger(data.position) || data.position < 0)) {
    throw new AppError("List position must be a non-negative integer", 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: projectId },
      data: { revision: { increment: 1 } },
    });
    const list = await tx.boardList.findFirst({
      where: { id: listId, projectId },
    });
    if (!list) throw new AppError("List not found", 404);

    const updated = await tx.boardList.update({
      where: { id: listId },
      data: {
        name: data.name?.trim(),
        position: data.position,
        archivedAt:
          data.archived === undefined
            ? undefined
            : data.archived
              ? new Date()
              : null,
      },
    });
    const changed = [
      data.name !== undefined && data.name.trim() !== list.name,
      data.position !== undefined && data.position !== list.position,
      data.archived !== undefined && Boolean(list.archivedAt) !== data.archived,
    ].some(Boolean);
    if (changed) {
      const action = data.archived !== undefined && Boolean(list.archivedAt) !== data.archived
        ? data.archived ? "list.archived" : "list.restored"
        : data.position !== undefined && data.position !== list.position
          ? "list.reordered"
          : "list.renamed";
      await tx.boardActivity.create({
        data: {
          projectId,
          actorId: userId,
          targetType: "list",
          targetId: listId,
          action,
          description: `${action.replace("list.", "").replace(".", " ")} list “${list.name}”`,
          beforeState: {
            id: list.id,
            name: list.name,
            position: list.position,
            archivedAt: list.archivedAt?.toISOString() ?? null,
          },
          undoable: true,
        },
      });
    }

    if (data.position !== undefined && data.position !== list.position) {
      const activeLists = await tx.boardList.findMany({
        where: { projectId, archivedAt: null, id: { not: listId } },
        orderBy: [{ position: "asc" }, { id: "asc" }],
      });
      activeLists.splice(Math.min(data.position, activeLists.length), 0, updated);
      for (const [position, item] of activeLists.entries()) {
        await tx.boardList.update({ where: { id: item.id }, data: { position } });
      }
    }

    return updated;
  });
  publishBoardChange(projectId);
  return updated;
}

export async function deleteBoardList(
  userId: string,
  projectId: string,
  listId: string,
) {
  await requireWriteAccess(userId, projectId);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: projectId },
      data: { revision: { increment: 1 } },
    });
    const list = await tx.boardList.findFirst({
      where: { id: listId, projectId },
      include: { _count: { select: { tasks: true } } },
    });
    if (!list) throw new AppError("List not found", 404);
    if (list._count.tasks > 0) {
      throw new AppError("Move or archive the cards before deleting this list", 409);
    }
    await tx.boardActivity.create({
      data: {
        projectId,
        actorId: userId,
        targetType: "list",
        targetId: listId,
        action: "list.deleted",
        description: `deleted list “${list.name}”`,
        beforeState: {
          id: list.id,
          name: list.name,
          position: list.position,
          archivedAt: list.archivedAt?.toISOString() ?? null,
        },
        undoable: true,
      },
    });
    await tx.boardList.delete({ where: { id: listId } });
  });
  publishBoardChange(projectId);
}
