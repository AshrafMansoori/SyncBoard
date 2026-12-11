
import api from "./api";

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  members: {
    userId: string;
    role: WorkspaceRole;
  }[];
}

export type WorkspaceRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export interface WorkspaceMember {
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: { id: string; name: string; email: string };
}

export interface CreateWorkspaceData {
  name: string;
  description?: string;
}

export async function getWorkspaces(): Promise<Workspace[]> {
  const response = await api.get("/workspaces");
  return response.data.data;
}

export async function createWorkspace(
  data: CreateWorkspaceData
): Promise<Workspace> {
  const response = await api.post("/workspaces", data);
  return response.data.data;
}

export async function updateWorkspace(
  workspaceId: string,
  data: CreateWorkspaceData,
): Promise<Workspace> {
  const response = await api.patch(`/workspaces/${workspaceId}`, data);
  return response.data.data;
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await api.delete(`/workspaces/${workspaceId}`);
}

export async function getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const response = await api.get(`/workspaces/${workspaceId}/members`);
  return response.data.data;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  data: { email?: string; role: Exclude<WorkspaceRole, "OWNER"> },
): Promise<{ inviteUrl: string; expiresAt: string; invitedEmail: string | null }> {
  const response = await api.post(`/workspaces/${workspaceId}/invitations`, data);
  return response.data.data;
}

export async function acceptWorkspaceInvitation(token: string): Promise<{ workspaceId: string }> {
  const response = await api.post("/workspaces/invitations/accept", { token });
  return response.data.data;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  userId: string,
  role: Exclude<WorkspaceRole, "OWNER">,
): Promise<void> {
  await api.patch(`/workspaces/${workspaceId}/members/${userId}`, { role });
}

export async function removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
  await api.delete(`/workspaces/${workspaceId}/members/${userId}`);
}
