
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

interface CreateTaskInput {
  title: string;
  description?: string;
  projectId: string;
  assigneeId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string;
}

interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  assigneeId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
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

  const project = await checkProjectAccess(userId, data.projectId);

  if (data.assigneeId) {
    await checkAssignee(project.workspaceId, data.assigneeId);
  }

  return prisma.task.create({
    data: {
      title,
      description: data.description?.trim() || null,
      projectId: project.id,
      assigneeId: data.assigneeId || null,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate
        ? parseDueDate(data.dueDate)
        : null,
    },
  });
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
  const task = await getTaskById(userId, taskId);

  if (data.title !== undefined && !data.title.trim()) {
    throw new AppError("Task title cannot be empty", 400);
  }

  if (data.assigneeId) {
    await checkAssignee(task.project.workspaceId, data.assigneeId);
  }

  return prisma.task.update({
    where: { id: taskId },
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
    },
  });
}

// Delete task
export async function deleteTask(
  userId: string,
  taskId: string
) {
  await getTaskById(userId, taskId);

  return prisma.task.delete({
    where: { id: taskId },
  });
}
