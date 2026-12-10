
import api from "./api";

export interface Project {
  id: string;
  name: string;
  description: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectData {
  name: string;
  description?: string;
  workspaceId: string;
}

export async function getWorkspaceProjects(
  workspaceId: string
): Promise<Project[]> {
  const response = await api.get(
    `/projects/workspace/${workspaceId}`
  );

  return response.data.data;
}

export async function createProject(
  data: CreateProjectData
): Promise<Project> {
  const response = await api.post("/projects", data);

  return response.data.data;
}
