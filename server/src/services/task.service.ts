
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";
import { canWriteWorkspaceContent } from "../security/permissions.js";
import { publishBoardChange } from "./realtime.service.js";

type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

interface CreateTaskInput {
  title: string;
  description?: string;
  projectId: string;
  listId?: string;
  position?: number;
  assigneeId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  assigneeId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  expectedRevision?: number;
}

// Check whether user belongs to the project's workspace
async function checkProjectAccess(userId: string, projectId: string) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      workspace: {
        members: {
          some: { userId },
        },
      },
    },
    select: {
      id: true,
      workspaceId: true,
      archivedAt: true,
    },
  });

  if (!project) {
    throw new AppError(
      "Project not found or you are not a workspace member",
      403
    );
  }

  return project;
}

async function checkProjectWriteAccess(userId: string, projectId: string) {
  const project = await checkProjectAccess(userId, projectId);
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
    throw new AppError("Viewers cannot change tasks", 403);
  }
  if (project.archivedAt) {
    throw new AppError("Restore this archived board before changing its cards", 409);
  }

  return project;
}

async function checkWorkspaceWriteAccess(userId: string, workspaceId: string) {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
    select: { role: true },
  });

  if (!membership) {
    throw new AppError("You are not a member of this workspace", 403);
  }

  if (!canWriteWorkspaceContent(membership.role)) {
    throw new AppError("Viewers cannot change tasks", 403);
  }
}

// Check whether an assignee belongs to the workspace
async function checkAssignee(
  workspaceId: string,
  assigneeId: string
) {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId: assigneeId,
      },
    },
  });

  if (!membership) {
    throw new AppError(
      "Assignee must be a member of this workspace",
      400
    );
  }
}

// Validate date input
function parseDueDate(date: string): Date {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError("Invalid due date", 400);
  }

  return parsedDate;
}

// Create task
export async function createTask(
  userId: string,
  data: CreateTaskInput
) {
  const title = data.title.trim();

  if (!title) {
    throw new AppError("Task title is required", 400);
  }

  const project = await checkProjectWriteAccess(userId, data.projectId);

  if (data.assigneeId) {
    await checkAssignee(project.workspaceId, data.assigneeId);
  }

  const status = data.status ?? "TODO";
  const defaultListName = {
    TODO: "To do",
    IN_PROGRESS: "In progress",
    DONE: "Done",
  }[status];

  const task = await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: project.id },
      data: { revision: { increment: 1 } },
    });
    const list = await tx.boardList.findFirst({
      where: {
        id: data.listId,
        projectId: project.id,
        name: data.listId ? undefined : defaultListName,
        archivedAt: null,
      },
    });
    if (!list) {
      throw new AppError("The corresponding board list is unavailable", 409);
    }
    const existingCards = await tx.task.findMany({
      where: { listId: list.id, archivedAt: null },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, position: true },
    });
    if (data.position !== undefined && (!Number.isInteger(data.position) || data.position < 0)) {
      throw new AppError("Position must be a non-negative integer", 400);
    }
    const position = Math.min(data.position ?? existingCards.length, existingCards.length);
    for (const [index, card] of existingCards.entries()) {
      const nextPosition = index >= position ? index + 1 : index;
      if (card.position !== nextPosition) {
        await tx.task.update({
          where: { id: card.id },
          data: { position: nextPosition, revision: { increment: 1 } },
        });
      }
    }
    const created = await tx.task.create({
      data: {
        title,
        description: data.description?.trim() || null,
        projectId: project.id,
        listId: list.id,
        position,
        assigneeId: data.assigneeId || null,
        status,
        priority: data.priority,
        dueDate: data.dueDate ? parseDueDate(data.dueDate) : null,
      },
    });
    await tx.boardActivity.create({
      data: {
        projectId: project.id,
        taskId: created.id,
        actorId: userId,
        targetType: "task",
        targetId: created.id,
        action: "card.created",
        description: `created “${created.title}”`,
        beforeState: { created: true },
        afterRevision: created.revision,
        undoable: true,
      },
    });
    if (created.assigneeId && created.assigneeId !== userId) {
      await tx.notification.create({
        data: {
          userId: created.assigneeId,
          projectId: project.id,
          taskId: created.id,
          kind: "assignment",
          content: `You were assigned to “${created.title}”`,
          sourceKey: `assignment:${created.id}:${created.revision}`,
        },
      });
    }
    return created;
  });
  publishBoardChange(project.id);
  return task;
}

// Get all tasks of a project
export async function getProjectTasks(
  userId: string,
  projectId: string
) {
  await checkProjectAccess(userId, projectId);

  return prisma.task.findMany({
    where: { projectId },
    include: {
      labels: { include: { label: true } },
      checklistItems: { orderBy: [{ position: "asc" }, { id: "asc" }] },
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAssignedTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      assigneeId: userId,
      archivedAt: null,
      project: {
        archivedAt: null,
        workspace: { members: { some: { userId } } },
      },
      list: { archivedAt: null },
    },
    include: {
      project: { select: { id: true, name: true } },
      list: { select: { id: true, name: true } },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
  });
}

// Get single task
export async function getTaskById(
  userId: string,
  taskId: string
) {
  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      project: {
        workspace: {
          members: {
            some: { userId },
          },
        },
      },
    },
    include: {
      labels: { include: { label: true } },
      checklistItems: { orderBy: [{ position: "asc" }, { id: "asc" }] },
      assignee: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      project: {
        select: {
          id: true,
          name: true,
          workspaceId: true,
        },
      },
    },
  });

  if (!task) {
    throw new AppError("Task not found or access denied", 404);
  }

  return task;
}

// Update task
export async function updateTask(
  userId: string,
  taskId: string,
  data: UpdateTaskInput
) {
  const initialTask = await getTaskById(userId, taskId);
  await checkWorkspaceWriteAccess(userId, initialTask.project.workspaceId);

  if (data.title !== undefined && !data.title.trim()) {
    throw new AppError("Task title cannot be empty", 400);
  }

  if (data.assigneeId) {
    await checkAssignee(initialTask.project.workspaceId, data.assigneeId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: initialTask.projectId },
      data: { revision: { increment: 1 } },
    });
    const currentTask = await tx.task.findUnique({
      where: { id: taskId },
      select: {
        revision: true,
        listId: true,
        position: true,
        title: true,
        description: true,
        assigneeId: true,
        status: true,
        priority: true,
        dueDate: true,
        archivedAt: true,
      },
    });
    if (!currentTask) throw new AppError("Task not found", 404);
    if (
      data.expectedRevision !== undefined &&
      data.expectedRevision !== currentTask.revision
    ) {
      throw new AppError(
        "This card changed since you opened it. Reloaded changes are available.",
        409,
      );
    }

    let listId: string | undefined;
    let position: number | undefined;
    if (data.status !== undefined) {
      const defaultListName = {
        TODO: "To do",
        IN_PROGRESS: "In progress",
        DONE: "Done",
      }[data.status];
      const list = await tx.boardList.findFirst({
        where: {
          projectId: initialTask.projectId,
          name: defaultListName,
          archivedAt: null,
        },
      });
      if (!list) {
        throw new AppError("The corresponding board list is unavailable", 409);
      }
      listId = list.id;
      if (list.id !== currentTask.listId) {
        const destinationCards = await tx.task.findMany({
          where: { listId: list.id, archivedAt: null },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: { id: true, position: true },
        });
        position = destinationCards.length;
        for (const [index, card] of destinationCards.entries()) {
          if (card.position !== index) {
            await tx.task.update({
              where: { id: card.id },
              data: { position: index, revision: { increment: 1 } },
            });
          }
        }
      }
    }

    const result = await tx.task.updateMany({
      where: { id: taskId, revision: currentTask.revision },
      data: {
        title: data.title?.trim(),
        description:
          data.description === undefined
            ? undefined
            : data.description?.trim() || null,
        assigneeId: data.assigneeId,
        status: data.status,
        priority: data.priority,
        dueDate:
          data.dueDate === undefined
            ? undefined
            : data.dueDate === null
              ? null
              : parseDueDate(data.dueDate),
        listId,
        position,
        revision: { increment: 1 },
      },
    });
    if (result.count !== 1) {
      throw new AppError("This card changed. Please reload and try again.", 409);
    }
    const nextRevision = currentTask.revision + 1;
    await tx.boardActivity.create({
      data: {
        projectId: initialTask.projectId,
        taskId,
        actorId: userId,
        targetType: "task",
        targetId: taskId,
        action: data.assigneeId !== undefined && data.assigneeId !== currentTask.assigneeId
          ? "card.assigned"
          : "card.edited",
        description: data.assigneeId !== undefined && data.assigneeId !== currentTask.assigneeId
          ? `changed the assignee on “${currentTask.title}”`
          : `edited “${currentTask.title}”`,
        beforeState: {
          title: currentTask.title,
          description: currentTask.description,
          assigneeId: currentTask.assigneeId,
          status: currentTask.status,
          priority: currentTask.priority,
          dueDate: currentTask.dueDate?.toISOString() ?? null,
          listId: currentTask.listId,
          position: currentTask.position,
          archivedAt: currentTask.archivedAt?.toISOString() ?? null,
        },
        afterRevision: nextRevision,
        undoable: true,
      },
    });
    if (data.assigneeId && data.assigneeId !== currentTask.assigneeId && data.assigneeId !== userId) {
      await tx.notification.create({
        data: {
          userId: data.assigneeId,
          projectId: initialTask.projectId,
          taskId,
          kind: "assignment",
          content: `You were assigned to “${currentTask.title}”`,
          sourceKey: `assignment:${taskId}:${nextRevision}`,
        },
      });
    }
    if (listId && listId !== currentTask.listId) {
      const sourceCards = await tx.task.findMany({
        where: { listId: currentTask.listId, archivedAt: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, position: true },
      });
      for (const [index, card] of sourceCards.entries()) {
        if (card.position !== index) {
          await tx.task.update({
            where: { id: card.id },
            data: { position: index, revision: { increment: 1 } },
          });
        }
      }
    }
  });

  const updatedTask = await getTaskById(userId, taskId);
  publishBoardChange(initialTask.projectId);
  return updatedTask;
}

export async function moveTask(
  userId: string,
  taskId: string,
  listId: string,
  position: number,
  expectedRevision?: number,
) {
  const task = await getTaskById(userId, taskId);
  await checkWorkspaceWriteAccess(userId, task.project.workspaceId);
  if (!Number.isInteger(position) || position < 0) {
    throw new AppError("Position must be a non-negative integer", 400);
  }

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: task.projectId },
      data: { revision: { increment: 1 } },
    });
    const current = await tx.task.findUnique({
      where: { id: taskId },
      select: {
        revision: true,
        listId: true,
        position: true,
        title: true,
        description: true,
        assigneeId: true,
        status: true,
        priority: true,
        dueDate: true,
        archivedAt: true,
      },
    });
    if (!current) throw new AppError("Task not found", 404);
    if (expectedRevision !== undefined && expectedRevision !== current.revision) {
      throw new AppError(
        "This card changed since you opened it. Reloaded changes are available.",
        409,
      );
    }
    const destination = await tx.boardList.findFirst({
      where: { id: listId, projectId: task.projectId, archivedAt: null },
    });
    if (!destination) throw new AppError("Destination list not found", 404);

    const sourceCards = await tx.task.findMany({
      where: { listId: current.listId, archivedAt: null, id: { not: taskId } },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, position: true },
    });
    const destinationCards =
      current.listId === listId
        ? sourceCards
        : await tx.task.findMany({
            where: { listId, archivedAt: null },
            orderBy: [{ position: "asc" }, { id: "asc" }],
            select: { id: true, position: true },
          });
    const targetPosition = Math.min(position, destinationCards.length);
    destinationCards.splice(targetPosition, 0, {
      id: taskId,
      position: targetPosition,
    });

    const statusByListName: Record<string, TaskStatus> = {
      "To do": "TODO",
      "In progress": "IN_PROGRESS",
      Done: "DONE",
    };
    const newStatus = statusByListName[destination.name];
    await tx.task.update({
      where: { id: taskId },
      data: {
        listId,
        position: targetPosition,
        revision: { increment: 1 },
        status: newStatus,
      },
    });
    await tx.boardActivity.create({
      data: {
        projectId: task.projectId,
        taskId,
        actorId: userId,
        targetType: "task",
        targetId: taskId,
        action: "card.moved",
        description: `moved “${current.title}”`,
        beforeState: {
          title: current.title,
          description: current.description,
          assigneeId: current.assigneeId,
          status: current.status,
          priority: current.priority,
          dueDate: current.dueDate?.toISOString() ?? null,
          listId: current.listId,
          position: current.position,
          archivedAt: current.archivedAt?.toISOString() ?? null,
        },
        afterRevision: current.revision + 1,
        undoable: true,
      },
    });
    for (const [index, card] of destinationCards.entries()) {
      if (card.id !== taskId && card.position !== index) {
        await tx.task.update({
          where: { id: card.id },
          data: { position: index, revision: { increment: 1 } },
        });
      }
    }
    if (current.listId !== listId) {
      for (const [index, card] of sourceCards.entries()) {
        if (card.position !== index) {
          await tx.task.update({
            where: { id: card.id },
            data: { position: index, revision: { increment: 1 } },
          });
        }
      }
    }
  });

  const updatedTask = await getTaskById(userId, taskId);
  publishBoardChange(task.projectId);
  return updatedTask;
}

export async function archiveTask(
  userId: string,
  taskId: string,
  archived: boolean,
  expectedRevision?: number,
) {
  const task = await getTaskById(userId, taskId);
  await checkWorkspaceWriteAccess(userId, task.project.workspaceId);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: task.projectId },
      data: { revision: { increment: 1 } },
    });
    const current = await tx.task.findUnique({
      where: { id: taskId },
      select: {
        listId: true,
        status: true,
        archivedAt: true,
        revision: true,
        title: true,
        description: true,
        assigneeId: true,
        priority: true,
        dueDate: true,
        position: true,
      },
    });
    if (!current) throw new AppError("Card not found", 404);
    if (expectedRevision !== undefined && current.revision !== expectedRevision) {
      throw new AppError("This card changed since you opened it. Reloaded changes are available.", 409);
    }
    if (Boolean(current.archivedAt) === archived) return;

    let listId = current.listId;
    let position: number | undefined;
    if (!archived) {
      const currentList = await tx.boardList.findFirst({
        where: { id: current.listId, archivedAt: null },
        select: { id: true },
      });
      if (!currentList) {
        const defaultListName = {
          TODO: "To do",
          IN_PROGRESS: "In progress",
          DONE: "Done",
        }[current.status];
        const defaultList = await tx.boardList.findFirst({
          where: {
            projectId: task.projectId,
            name: defaultListName,
            archivedAt: null,
          },
        });
        if (!defaultList) {
          throw new AppError("Restore a board list before restoring this card", 409);
        }
        listId = defaultList.id;
      }
      position = await tx.task.count({
        where: { listId, archivedAt: null },
      });
    }

    await tx.task.update({
      where: { id: taskId },
      data: {
        archivedAt: archived ? new Date() : null,
        listId,
        position,
        revision: { increment: 1 },
      },
    });
    await tx.boardActivity.create({
      data: {
        projectId: task.projectId,
        taskId,
        actorId: userId,
        targetType: "task",
        targetId: taskId,
        action: archived ? "card.archived" : "card.restored",
        description: `${archived ? "archived" : "restored"} “${current.title}”`,
        beforeState: {
          title: current.title,
          description: current.description,
          assigneeId: current.assigneeId,
          status: current.status,
          priority: current.priority,
          dueDate: current.dueDate?.toISOString() ?? null,
          listId: current.listId,
          position: current.position,
          archivedAt: current.archivedAt?.toISOString() ?? null,
        },
        afterRevision: current.revision + 1,
        undoable: true,
      },
    });
  });
  publishBoardChange(task.projectId);
  return getTaskById(userId, taskId);
}

// Delete task
export async function deleteTask(
  userId: string,
  taskId: string,
  expectedRevision?: number,
) {
  const task = await getTaskById(userId, taskId);
  await checkWorkspaceWriteAccess(userId, task.project.workspaceId);

  const deletedTask = await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: task.projectId },
      data: { revision: { increment: 1 } },
    });
    const current = await tx.task.findUnique({
      where: { id: taskId },
      select: { revision: true },
    });
    if (!current) throw new AppError("Card not found", 404);
    if (expectedRevision !== undefined && current.revision !== expectedRevision) {
      throw new AppError("This card changed since you opened it. Reloaded changes are available.", 409);
    }
    await tx.boardActivity.create({
      data: {
        projectId: task.projectId,
        taskId,
        actorId: userId,
        targetType: "task",
        targetId: taskId,
        action: "card.deleted",
        description: `deleted “${task.title}”`,
      },
    });
    return tx.task.delete({ where: { id: taskId } });
  });
  publishBoardChange(task.projectId);
  return deletedTask;
}
