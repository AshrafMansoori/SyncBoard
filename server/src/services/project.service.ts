import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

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

  return prisma.project.create({
    data: {
      name,
      description: data.description?.trim() || null,
      workspaceId: data.workspaceId,
    },
  });
}

export async function getWorkspaceProjects(
  userId: string,
  workspaceId: string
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
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
  });
}