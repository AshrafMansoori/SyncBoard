import prisma from "../config/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import AppError from "../utils/AppError.js";
import { canWriteWorkspaceContent } from "../security/permissions.js";
import { publishBoardChange } from "./realtime.service.js";

type ActivityData = {
  projectId: string;
  taskId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  actorId: string;
  action: string;
  description: string;
  beforeState?: object | null;
  afterRevision?: number | null;
  undoable?: boolean;
};

async function getProjectAccess(userId: string, projectId: string, write = false) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, workspace: { members: { some: { userId } } } },
    select: { id: true, workspaceId: true, archivedAt: true },
  });
  if (!project) throw new AppError("Board not found or access denied", 404);
  if (write) {
    const membership = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: project.workspaceId, userId } },
      select: { role: true },
    });
    if (!membership || !canWriteWorkspaceContent(membership.role)) {
      throw new AppError("Viewers cannot change this board", 403);
    }
    if (project.archivedAt) throw new AppError("Restore this archived board before changing it", 409);
  }
  return project;
}

async function getTaskAccess(userId: string, taskId: string, write = false) {
  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      project: { workspace: { members: { some: { userId } } } },
    },
    select: {
      id: true,
      title: true,
      projectId: true,
      revision: true,
      project: { select: { workspaceId: true, archivedAt: true } },
    },
  });
  if (!task) throw new AppError("Card not found or access denied", 404);
  if (write) await getProjectAccess(userId, task.projectId, true);
  return task;
}

async function recordActivity(tx: Prisma.TransactionClient, data: ActivityData) {
  await tx.boardActivity.create({
    data: {
      projectId: data.projectId,
      taskId: data.taskId ?? null,
      targetType: data.targetType ?? (data.taskId ? "task" : null),
      targetId: data.targetId ?? data.taskId ?? null,
      actorId: data.actorId,
      action: data.action,
      description: data.description,
      beforeState: data.beforeState ?? undefined,
      afterRevision: data.afterRevision ?? undefined,
      undoable: data.undoable ?? false,
    },
  });
}

export async function getProjectLabels(userId: string, projectId: string) {
  await getProjectAccess(userId, projectId);
  return prisma.label.findMany({
    where: { projectId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export async function createProjectLabel(
  userId: string,
  projectId: string,
  name: string,
  color: string,
) {
  const project = await getProjectAccess(userId, projectId, true);
  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 32) {
    throw new AppError("Label names must be between 1 and 32 characters", 400);
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new AppError("Choose a valid six-digit hex label color", 400);
  }
  const existing = await prisma.label.findUnique({
    where: { projectId_name: { projectId, name: normalizedName } },
  });
  if (existing) throw new AppError("A label with that name already exists", 409);
  const label = await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: { revision: { increment: 1 } } });
    const created = await tx.label.create({ data: { projectId, name: normalizedName, color } });
    await recordActivity(tx, {
      projectId: project.id,
      actorId: userId,
      action: "label.created",
      description: `created label “${created.name}”`,
    });
    return created;
  });
  publishBoardChange(projectId);
  return label;
}

export async function deleteProjectLabel(userId: string, projectId: string, labelId: string) {
  const project = await getProjectAccess(userId, projectId, true);
  const label = await prisma.label.findFirst({ where: { id: labelId, projectId } });
  if (!label) throw new AppError("Label not found", 404);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: { revision: { increment: 1 } } });
    await tx.label.delete({ where: { id: labelId } });
    await recordActivity(tx, {
      projectId: project.id,
      actorId: userId,
      action: "label.deleted",
      description: `deleted label “${label.name}”`,
    });
  });
  publishBoardChange(projectId);
}

export async function setTaskLabels(
  userId: string,
  taskId: string,
  labelIds: string[],
  expectedRevision?: number,
) {
  const task = await getTaskAccess(userId, taskId, true);
  const uniqueIds = [...new Set(labelIds)];
  if (uniqueIds.length !== labelIds.length || uniqueIds.length > 20) {
    throw new AppError("Choose up to 20 unique labels", 400);
  }
  const labels = await prisma.label.findMany({
    where: { id: { in: uniqueIds }, projectId: task.projectId },
    select: { id: true, name: true },
  });
  if (labels.length !== uniqueIds.length) throw new AppError("A selected label is unavailable", 400);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: task.projectId }, data: { revision: { increment: 1 } } });
    const current = await tx.task.findUniqueOrThrow({
      where: { id: taskId },
      select: { revision: true },
    });
    if (expectedRevision !== undefined && current.revision !== expectedRevision) {
      throw new AppError("This card changed. Reload and try again.", 409);
    }
    await tx.taskLabel.deleteMany({ where: { taskId } });
    if (uniqueIds.length) {
      await tx.taskLabel.createMany({ data: uniqueIds.map((labelId) => ({ taskId, labelId })) });
    }
    await tx.task.update({ where: { id: taskId }, data: { revision: { increment: 1 } } });
    await recordActivity(tx, {
      projectId: task.projectId,
      taskId,
      actorId: userId,
      action: "card.labels",
      description: `updated labels on “${task.title}”`,
      afterRevision: current.revision + 1,
    });
  });
  publishBoardChange(task.projectId);
  return prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    include: { labels: { include: { label: true } } },
  });
}

export async function addChecklistItem(
  userId: string,
  taskId: string,
  text: string,
  expectedRevision: number,
) {
  const task = await getTaskAccess(userId, taskId, true);
  const normalized = text.trim();
  if (!normalized || normalized.length > 240) {
    throw new AppError("Checklist items must be between 1 and 240 characters", 400);
  }
  const item = await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: task.projectId }, data: { revision: { increment: 1 } } });
    const currentTask = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { revision: true } });
    if (currentTask.revision !== expectedRevision) {
      throw new AppError("This card changed. Reload and retry the checklist update.", 409);
    }
    const position = await tx.checklistItem.count({ where: { taskId } });
    const created = await tx.checklistItem.create({ data: { taskId, text: normalized, position } });
    await tx.task.update({ where: { id: taskId }, data: { revision: { increment: 1 } } });
    await recordActivity(tx, {
      projectId: task.projectId,
      taskId,
      actorId: userId,
      action: "checklist.added",
      description: `added a checklist item to “${task.title}”`,
    });
    return created;
  });
  publishBoardChange(task.projectId);
  return item;
}

export async function listChecklistItems(userId: string, taskId: string) {
  await getTaskAccess(userId, taskId);
  return prisma.checklistItem.findMany({
    where: { taskId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
}

export async function updateChecklistItem(
  userId: string,
  taskId: string,
  itemId: string,
  data: { text?: string; completed?: boolean },
  expectedRevision: number,
) {
  const task = await getTaskAccess(userId, taskId, true);
  if (data.text !== undefined && (!data.text.trim() || data.text.trim().length > 240)) {
    throw new AppError("Checklist item text must be between 1 and 240 characters", 400);
  }
  const current = await prisma.checklistItem.findFirst({ where: { id: itemId, taskId } });
  if (!current) throw new AppError("Checklist item not found", 404);
  const item = await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: task.projectId }, data: { revision: { increment: 1 } } });
    const currentTask = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { revision: true } });
    if (currentTask.revision !== expectedRevision) {
      throw new AppError("This card changed. Reload and retry the checklist update.", 409);
    }
    const updated = await tx.checklistItem.update({
      where: { id: itemId },
      data: { text: data.text?.trim(), completed: data.completed },
    });
    await tx.task.update({ where: { id: taskId }, data: { revision: { increment: 1 } } });
    await recordActivity(tx, {
      projectId: task.projectId,
      taskId,
      actorId: userId,
      action: data.completed === undefined ? "checklist.edited" : "checklist.toggled",
      description: data.completed === undefined
        ? `edited a checklist item on “${task.title}”`
        : `${data.completed ? "completed" : "reopened"} a checklist item on “${task.title}”`,
    });
    return updated;
  });
  publishBoardChange(task.projectId);
  return item;
}

export async function deleteChecklistItem(
  userId: string,
  taskId: string,
  itemId: string,
  expectedRevision: number,
) {
  const task = await getTaskAccess(userId, taskId, true);
  const item = await prisma.checklistItem.findFirst({ where: { id: itemId, taskId } });
  if (!item) throw new AppError("Checklist item not found", 404);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: task.projectId }, data: { revision: { increment: 1 } } });
    const currentTask = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { revision: true } });
    if (currentTask.revision !== expectedRevision) {
      throw new AppError("This card changed. Reload and retry the checklist update.", 409);
    }
    await tx.checklistItem.delete({ where: { id: itemId } });
    await tx.checklistItem.updateMany({
      where: { taskId, position: { gt: item.position } },
      data: { position: { decrement: 1 } },
    });
    await tx.task.update({ where: { id: taskId }, data: { revision: { increment: 1 } } });
    await recordActivity(tx, {
      projectId: task.projectId,
      taskId,
      actorId: userId,
      action: "checklist.deleted",
      description: `removed a checklist item from “${task.title}”`,
    });
  });
  publishBoardChange(task.projectId);
}

export async function getTaskComments(userId: string, taskId: string) {
  await getTaskAccess(userId, taskId);
  return prisma.taskComment.findMany({
    where: { taskId },
    include: { user: { select: { id: true, name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

export async function createTaskComment(
  userId: string,
  taskId: string,
  content: string,
  expectedRevision: number,
) {
  const task = await getTaskAccess(userId, taskId, true);
  const text = content.trim();
  if (!text || text.length > 5000) throw new AppError("Comments must be between 1 and 5,000 characters", 400);
  const [actor, members] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } }),
    prisma.workspaceMember.findMany({
      where: { workspaceId: task.project.workspaceId, userId: { not: userId } },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);
  const mentioned = members.filter(({ user }) => {
    const escapedName = user.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`@${escapedName}(?=$|[\\s.,!?])`, "iu").test(text);
  });
  const commentId = await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: task.projectId }, data: { revision: { increment: 1 } } });
    const currentTask = await tx.task.findUniqueOrThrow({ where: { id: taskId }, select: { revision: true } });
    if (currentTask.revision !== expectedRevision) {
      throw new AppError("This card changed. Reload and retry your comment.", 409);
    }
    const created = await tx.taskComment.create({ data: { taskId, userId, content: text } });
    await tx.task.update({ where: { id: taskId }, data: { revision: { increment: 1 } } });
    if (mentioned.length) {
      await tx.notification.createMany({
        data: mentioned.map(({ user }) => ({
          userId: user.id,
          projectId: task.projectId,
          taskId,
          kind: "mention",
          content: `${actor.name} mentioned you on “${task.title}”`,
          sourceKey: `mention:${created.id}:${user.id}`,
        })),
        skipDuplicates: true,
      });
    }
    await recordActivity(tx, {
      projectId: task.projectId,
      taskId,
      actorId: userId,
      action: "comment.created",
      description: `commented on “${task.title}”`,
    });
    return created.id;
  });
  publishBoardChange(task.projectId);
  return prisma.taskComment.findUniqueOrThrow({
    where: { id: commentId },
    include: { user: { select: { id: true, name: true } } },
  });
}

export async function getBoardActivity(
  userId: string,
  projectId: string,
  taskId?: string,
) {
  await getProjectAccess(userId, projectId);
  if (taskId) {
    const task = await getTaskAccess(userId, taskId);
    if (task.projectId !== projectId) throw new AppError("Card does not belong to this board", 404);
  }
  return prisma.boardActivity.findMany({
    where: { projectId, ...(taskId ? { taskId } : {}) },
    include: {
      actor: { select: { id: true, name: true } },
      task: { select: { id: true, title: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
  });
}

export async function getTaskActivity(userId: string, taskId: string) {
  const task = await getTaskAccess(userId, taskId);
  return getBoardActivity(userId, task.projectId, taskId);
}

export async function undoLastBoardAction(userId: string, projectId: string) {
  await getProjectAccess(userId, projectId, true);
  const latest = await prisma.boardActivity.findFirst({
    where: { projectId, actorId: userId, undoneAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!latest) throw new AppError("There is no recent action to undo", 409);
  if (!latest.undoable || !latest.targetType || !latest.targetId || !latest.beforeState) {
    throw new AppError("Your latest board action cannot be undone", 409);
  }
  if (latest.targetType === "list") {
    const targetId = latest.targetId;
    const snapshot = latest.beforeState as {
      id: string;
      name: string;
      position: number;
      archivedAt: string | null;
      created?: boolean;
    };
    await prisma.$transaction(async (tx) => {
      await tx.project.update({ where: { id: projectId }, data: { revision: { increment: 1 } } });
      const laterAction = await tx.boardActivity.findFirst({
        where: {
          projectId,
          targetType: "list",
          targetId,
          createdAt: { gt: latest.createdAt },
          undoneAt: null,
        },
        select: { id: true },
      });
      if (laterAction) throw new AppError("This list changed after your action", 409);

      const list = await tx.boardList.findFirst({
        where: { id: targetId, projectId },
      });
      if (latest.action === "list.created") {
        if (!list) throw new AppError("This list no longer exists", 409);
        const taskCount = await tx.task.count({ where: { listId: list.id } });
        if (taskCount > 0) throw new AppError("Move or delete cards from this list before undoing its creation", 409);
        await tx.boardList.delete({ where: { id: list.id } });
        const activeLists = await tx.boardList.findMany({
          where: { projectId, archivedAt: null },
          orderBy: [{ position: "asc" }, { id: "asc" }],
        });
        for (const [position, activeList] of activeLists.entries()) {
          if (activeList.position !== position) {
            await tx.boardList.update({ where: { id: activeList.id }, data: { position } });
          }
        }
      } else if (latest.action === "list.deleted") {
        if (list) throw new AppError("A list with this identity has already been restored", 409);
        const restored = await tx.boardList.create({
          data: {
            id: snapshot.id,
            projectId,
            name: snapshot.name,
            position: snapshot.position,
            archivedAt: snapshot.archivedAt ? new Date(snapshot.archivedAt) : null,
          },
        });
        if (!restored.archivedAt) {
          const activeLists = await tx.boardList.findMany({
            where: { projectId, archivedAt: null, id: { not: restored.id } },
            orderBy: [{ position: "asc" }, { id: "asc" }],
          });
          activeLists.splice(Math.min(snapshot.position, activeLists.length), 0, restored);
          for (const [position, activeList] of activeLists.entries()) {
            if (activeList.position !== position) {
              await tx.boardList.update({ where: { id: activeList.id }, data: { position } });
            }
          }
        }
      } else {
        if (!list) throw new AppError("This list no longer exists", 409);
        const restored = await tx.boardList.update({
          where: { id: list.id },
          data: {
            name: snapshot.name,
            archivedAt: snapshot.archivedAt ? new Date(snapshot.archivedAt) : null,
            position: snapshot.position,
          },
        });
        if (!restored.archivedAt) {
          const activeLists = await tx.boardList.findMany({
            where: { projectId, archivedAt: null, id: { not: restored.id } },
            orderBy: [{ position: "asc" }, { id: "asc" }],
          });
          activeLists.splice(Math.min(snapshot.position, activeLists.length), 0, restored);
          for (const [position, activeList] of activeLists.entries()) {
            if (activeList.position !== position) {
              await tx.boardList.update({ where: { id: activeList.id }, data: { position } });
            }
          }
        }
      }
      await tx.boardActivity.update({ where: { id: latest.id }, data: { undoneAt: new Date() } });
      await tx.boardActivity.create({
        data: {
          projectId,
          actorId: userId,
          targetType: "list",
          targetId: latest.targetId,
          action: "action.undone",
          description: `undid an action on list “${snapshot.name}”`,
        },
      });
    });
    publishBoardChange(projectId);
    return { undoneActivityId: latest.id };
  }
  if (latest.targetType !== "task" || !latest.taskId || latest.afterRevision === null) {
    throw new AppError("Your latest board action cannot be undone", 409);
  }
  const changedSince = await prisma.boardActivity.findFirst({
    where: {
      projectId,
      targetType: "task",
      targetId: latest.targetId,
      createdAt: { gt: latest.createdAt },
      undoneAt: null,
    },
  });
  if (changedSince) throw new AppError("Another user changed this card after your action", 409);
  const task = await prisma.task.findUnique({ where: { id: latest.taskId } });
  if (!task || task.revision !== latest.afterRevision) {
    throw new AppError("This card has changed since your action; it is no longer safe to undo", 409);
  }
  if (latest.action === "card.created") {
    await prisma.$transaction(async (tx) => {
      await tx.project.update({ where: { id: projectId }, data: { revision: { increment: 1 } } });
      const current = await tx.task.findUniqueOrThrow({ where: { id: task.id }, select: { revision: true } });
      if (current.revision !== latest.afterRevision) {
        throw new AppError("This card changed while undo was being applied", 409);
      }
      const laterAction = await tx.boardActivity.findFirst({
        where: {
          projectId,
          targetType: "task",
          targetId: task.id,
          createdAt: { gt: latest.createdAt },
          undoneAt: null,
        },
        select: { id: true },
      });
      if (laterAction) throw new AppError("Another user changed this card after your action", 409);
      await tx.boardActivity.update({ where: { id: latest.id }, data: { undoneAt: new Date() } });
      await tx.task.delete({ where: { id: task.id } });
      await tx.boardActivity.create({
        data: {
          projectId,
          actorId: userId,
          targetType: "task",
          targetId: task.id,
          action: "action.undone",
          description: `undid creation of “${task.title}”`,
        },
      });
    });
    publishBoardChange(projectId);
    return { undoneActivityId: latest.id };
  }
  const before = latest.beforeState as {
    title: string;
    description: string | null;
    assigneeId: string | null;
    status: "TODO" | "IN_PROGRESS" | "DONE";
    priority: "LOW" | "MEDIUM" | "HIGH";
    dueDate: string | null;
    listId: string;
    position: number;
    archivedAt: string | null;
  };
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: { revision: { increment: 1 } } });
    const current = await tx.task.findUniqueOrThrow({ where: { id: task.id }, select: { revision: true } });
    if (current.revision !== latest.afterRevision) {
      throw new AppError("This card changed while undo was being applied", 409);
    }
    const laterAction = await tx.boardActivity.findFirst({
    where: {
      projectId,
      targetType: "task",
      targetId: task.id,
      createdAt: { gt: latest.createdAt },
      undoneAt: null,
    },
    select: { id: true },
    });
    if (laterAction) throw new AppError("Another user changed this card after your action", 409);
    const currentListCards = await tx.task.findMany({
      where: { listId: task.listId, archivedAt: null, id: { not: task.id } },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, position: true },
    });
    for (const [position, card] of currentListCards.entries()) {
      if (card.position !== position) {
        await tx.task.update({
          where: { id: card.id },
          data: { position, revision: { increment: 1 } },
        });
      }
    }
    if (!before.archivedAt) {
      const destinationCards = await tx.task.findMany({
        where: { listId: before.listId, archivedAt: null, id: { not: task.id } },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, position: true },
      });
      destinationCards.splice(Math.min(before.position, destinationCards.length), 0, {
        id: task.id,
        position: before.position,
      });
      for (const [position, card] of destinationCards.entries()) {
        if (card.id !== task.id && card.position !== position) {
          await tx.task.update({
            where: { id: card.id },
            data: { position, revision: { increment: 1 } },
          });
        }
      }
    }
    await tx.task.update({
      where: { id: task.id },
      data: {
        title: before.title,
        description: before.description,
        assigneeId: before.assigneeId,
        status: before.status,
        priority: before.priority,
        dueDate: before.dueDate ? new Date(before.dueDate) : null,
        listId: before.listId,
        position: before.position,
        archivedAt: before.archivedAt ? new Date(before.archivedAt) : null,
        revision: { increment: 1 },
      },
    });
    await tx.boardActivity.update({ where: { id: latest.id }, data: { undoneAt: new Date() } });
    await tx.boardActivity.create({
      data: {
        projectId,
        taskId: task.id,
        actorId: userId,
        targetType: "task",
        targetId: task.id,
        action: "action.undone",
        description: `undid an action on “${task.title}”`,
      },
    });
  });
  publishBoardChange(projectId);
  return { undoneActivityId: latest.id };
}

export async function listNotifications(userId: string) {
  return prisma.notification.findMany({
    where: {
      userId,
      project: { workspace: { members: { some: { userId } } } },
    },
    include: { project: { select: { id: true, name: true } }, task: { select: { id: true, title: true } } },
    orderBy: [{ readAt: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
      readAt: null,
      project: { workspace: { members: { some: { userId } } } },
    },
    data: { readAt: new Date() },
  });
  if (!result.count) {
    const exists = await prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
        project: { workspace: { members: { some: { userId } } } },
      },
      select: { id: true },
    });
    if (!exists) throw new AppError("Notification not found", 404);
  }
}

export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      project: { workspace: { members: { some: { userId } } } },
    },
    data: { readAt: new Date() },
  });
}

export async function createDueSoonNotifications() {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tasks = await prisma.task.findMany({
    where: {
      assigneeId: { not: null },
      dueDate: { gt: now, lte: cutoff },
      archivedAt: null,
      project: { archivedAt: null },
    },
    select: { id: true, title: true, projectId: true, assigneeId: true, dueDate: true },
  });
  if (!tasks.length) return 0;
  const result = await prisma.notification.createMany({
    data: tasks.flatMap((task) => task.assigneeId && task.dueDate ? [{
      userId: task.assigneeId,
      projectId: task.projectId,
      taskId: task.id,
      kind: "due_soon",
      content: `“${task.title}” is due within 24 hours`,
      sourceKey: `due:${task.id}:${task.dueDate.toISOString()}`,
    }] : []),
    skipDuplicates: true,
  });
  return result.count;
}

export async function updateBoardPresence(
  userId: string,
  projectId: string,
  clientId: string,
  cardId: string | null,
  editing: boolean,
) {
  await getProjectAccess(userId, projectId);
  if (editing && cardId) {
    await getProjectAccess(userId, projectId, true);
    const task = await getTaskAccess(userId, cardId);
    if (task.projectId !== projectId) throw new AppError("Card does not belong to this board", 404);
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  await prisma.boardPresence.upsert({
    where: { projectId_userId_clientId: { projectId, userId, clientId } },
    create: { projectId, userId, clientId, userName: user.name, cardId: editing ? cardId : null, editing, seenAt: new Date() },
    update: { userName: user.name, cardId: editing ? cardId : null, editing, seenAt: new Date() },
  });
}

export async function deleteBoardPresence(userId: string, projectId: string, clientId: string) {
  await getProjectAccess(userId, projectId);
  await prisma.boardPresence.deleteMany({ where: { projectId, userId, clientId } });
}

export async function getBoardPresence(userId: string, projectId: string) {
  await getProjectAccess(userId, projectId);
  return readActiveBoardPresence(projectId);
}

export async function readActiveBoardPresence(projectId: string) {
  const activeSince = new Date(Date.now() - 45_000);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { workspaceId: true },
  });
  if (!project) return [];
  const entries = await prisma.boardPresence.findMany({
    where: {
      projectId,
      seenAt: { gte: activeSince },
    },
    select: { userId: true, clientId: true, userName: true, cardId: true, editing: true },
  });
  if (!entries.length) return [];
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: project.workspaceId,
      userId: { in: entries.map(({ userId }) => userId) },
    },
    select: { userId: true },
  });
  const activeUserIds = new Set(memberships.map(({ userId }) => userId));
  return entries.filter(({ userId }) => activeUserIds.has(userId));
}
