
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
    role: "OWNER" | "ADMIN" | "MEMBER";
  }[];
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
