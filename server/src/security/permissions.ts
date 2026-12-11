import type { WorkspaceRole } from "../generated/prisma/enums.js";

export function canWriteWorkspaceContent(role: WorkspaceRole): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "MEMBER";
}

export function canManageWorkspace(role: WorkspaceRole): boolean {
  return role === "OWNER" || role === "ADMIN";
}
