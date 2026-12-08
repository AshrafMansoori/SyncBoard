
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

interface CreateWorkspaceInput {
  name: string;
  description?: string;
}

// CREATE WORKSPACE
export async function createWorkspace(
  userId: string,
  data: CreateWorkspaceInput
) {
  const name = data.name.trim();

  if (!name) {
    throw new AppError("Workspace name is required", 400);
  }

  const workspace = await prisma.workspace.create({
    data: {
      name,
      description: data.description?.trim() || null,
      ownerId: userId,

      members: {
        create: {
          userId,
          role: "OWNER",
        },
      },
    },
    include: {
      members: {
        select: {
          userId: true,
          role: true,
        },
      },
    },
  });

  return workspace;
}

// GET USER WORKSPACES
export async function getUserWorkspaces(userId: string) {
  return prisma.workspace.findMany({
    where: {
      members: {
        some: {
          userId,
        },
      },
    },
    include: {
      members: {
        select: {
          userId: true,
          role: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}
