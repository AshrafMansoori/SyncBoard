
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";
import { createHash, randomBytes } from "node:crypto";
import type { WorkspaceRole } from "../generated/prisma/enums.js";
import { canManageWorkspace } from "../security/permissions.js";
import { sendWorkspaceInvitationEmail } from "./mail.service.js";
import { revokeBoardAccess } from "./realtime.service.js";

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

export async function updateWorkspace(
  userId: string,
  workspaceId: string,
  data: { name: string; description?: string },
) {
  await requireWorkspaceManager(userId, workspaceId);
  return prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      name: data.name.trim(),
      description: data.description?.trim() || null,
    },
    include: {
      members: { select: { userId: true, role: true } },
    },
  });
}

export async function deleteWorkspace(userId: string, workspaceId: string) {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: {
      role: true,
      workspace: {
        select: {
          projects: {
            select: {
              id: true,
              workspace: {
                select: {
                  members: { select: { userId: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!membership || membership.role !== "OWNER") {
    throw new AppError("Only the workspace owner can delete this workspace", 403);
  }

  const projects = membership.workspace.projects;
  await prisma.workspace.delete({ where: { id: workspaceId } });
  for (const project of projects) {
    for (const member of project.workspace.members) {
      revokeBoardAccess(project.id, member.userId);
    }
  }
}

async function requireWorkspaceManager(userId: string, workspaceId: string) {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    include: { workspace: { select: { name: true, ownerId: true } } },
  });
  if (!membership || !canManageWorkspace(membership.role)) {
    throw new AppError("Only workspace owners and admins can manage this workspace", 403);
  }
  return membership;
}

export async function getWorkspaceMembers(userId: string, workspaceId: string) {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { id: true },
  });
  if (!membership) throw new AppError("Workspace not found or access denied", 404);
  return prisma.workspaceMember.findMany({
    where: { workspaceId },
    orderBy: { joinedAt: "asc" },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function createWorkspaceInvitation(
  userId: string,
  workspaceId: string,
  input: { email?: string; role: WorkspaceRole },
) {
  const manager = await requireWorkspaceManager(userId, workspaceId);
  if (input.role === "OWNER") {
    throw new AppError("The owner role cannot be granted by invitation", 400);
  }
  if (manager.role !== "OWNER" && input.role === "ADMIN") {
    throw new AppError("Only the workspace owner can invite admins", 403);
  }

  const invitedEmail = input.email?.trim().toLowerCase() || null;
  if (invitedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail)) {
    throw new AppError("A valid email address is required", 400);
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const invitation = await prisma.workspaceInvitation.create({
    data: {
      workspaceId,
      invitedById: userId,
      invitedEmail,
      role: input.role,
      tokenHash,
      expiresAt,
    },
    select: { id: true, role: true, invitedEmail: true, expiresAt: true },
  });
  const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  const inviteUrl = `${clientUrl}/invite/${token}`;

  if (invitedEmail) {
    try {
      await sendWorkspaceInvitationEmail(invitedEmail, manager.workspace.name, inviteUrl);
    } catch (error) {
      await prisma.workspaceInvitation.delete({ where: { id: invitation.id } });
      throw error;
    }
  }

  return { ...invitation, inviteUrl };
}

export async function acceptWorkspaceInvitation(userId: string, token: string) {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw new AppError("Invitation link is invalid or expired", 400);
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) throw new AppError("User not found", 404);

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.workspaceInvitation.findUnique({
      where: { tokenHash },
    });
    if (!invitation || invitation.expiresAt <= new Date()) {
      throw new AppError("Invitation link is invalid or expired", 410);
    }
    if (invitation.invitedEmail && invitation.invitedEmail !== user.email.toLowerCase()) {
      throw new AppError("This invitation was sent to a different email address", 403);
    }
    if (invitation.acceptedAt) {
      const priorMembership = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: invitation.workspaceId,
            userId,
          },
        },
        select: { workspaceId: true, role: true },
      });
      if (priorMembership) return priorMembership;
      throw new AppError("Invitation link was already used", 410);
    }
    const existingMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invitation.workspaceId,
          userId,
        },
      },
      select: { id: true },
    });
    if (existingMembership) {
      throw new AppError("You are already a member of this workspace", 409);
    }
    const accepted = await tx.workspaceInvitation.updateMany({
      where: {
        id: invitation.id,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { acceptedAt: new Date() },
    });
    if (accepted.count !== 1) {
      throw new AppError("Invitation link was already used or expired", 409);
    }
    const membership = await tx.workspaceMember.create({
      data: {
        workspaceId: invitation.workspaceId,
        userId,
        role: invitation.role,
      },
      select: { workspaceId: true, role: true },
    });
    return membership;
  });
}

export async function updateWorkspaceMemberRole(
  userId: string,
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole,
) {
  const manager = await requireWorkspaceManager(userId, workspaceId);
  if (role === "OWNER") throw new AppError("The workspace owner role cannot be reassigned", 400);
  const target = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: memberId } },
  });
  if (!target) throw new AppError("Workspace member not found", 404);
  if (target.role === "OWNER") throw new AppError("The workspace owner role cannot be changed", 403);
  if (manager.role !== "OWNER" && (target.role === "ADMIN" || role === "ADMIN")) {
    throw new AppError("Only the workspace owner can change admin roles", 403);
  }
  return prisma.workspaceMember.update({
    where: { workspaceId_userId: { workspaceId, userId: memberId } },
    data: { role },
    select: {
      userId: true,
      role: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function removeWorkspaceMember(
  userId: string,
  workspaceId: string,
  memberId: string,
) {
  const manager = await requireWorkspaceManager(userId, workspaceId);
  const target = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: memberId } },
  });
  if (!target) throw new AppError("Workspace member not found", 404);
  if (target.role === "OWNER" || manager.workspace.ownerId === memberId) {
    throw new AppError("The workspace owner cannot be removed", 403);
  }
  if (manager.role !== "OWNER" && target.role === "ADMIN") {
    throw new AppError("Only the workspace owner can remove admins", 403);
  }

  await prisma.workspaceMember.delete({
    where: { workspaceId_userId: { workspaceId, userId: memberId } },
  });
  await prisma.boardPresence.deleteMany({
    where: { userId: memberId, project: { workspaceId } },
  });
  const projects = await prisma.project.findMany({
    where: { workspaceId },
    select: { id: true },
  });
  for (const project of projects) revokeBoardAccess(project.id, memberId);
}
