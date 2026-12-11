
import api from "./api";

export interface Project {
  id: string;
  name: string;
  description: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
}

export interface BoardCard {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH";
  projectId: string;
  listId: string;
  position: number;
  revision: number;
  assigneeId: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  assignee?: { id: string; name: string; email: string } | null;
  labels?: { label: { id: string; name: string; color: string } }[];
  checklistItems?: { id: string; text: string; completed: boolean; position: number }[];
  comments?: {
    id: string;
    taskId: string;
    content: string;
    createdAt: string;
    user: { id: string; name: string };
  }[];
}

export interface BoardList {
  id: string;
  name: string;
  projectId: string;
  position: number;
  archivedAt?: string | null;
  tasks: BoardCard[];
}

export interface ProjectBoard extends Project {
  revision: number;
  currentRole: "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
  lists: BoardList[];
}

export interface CreateProjectData {
  name: string;
  description?: string;
  workspaceId: string;
}

export async function getWorkspaceProjects(
  workspaceId: string,
  includeArchived = false,
): Promise<Project[]> {
  const response = await api.get(
    `/projects/workspace/${workspaceId}`,
    { params: { includeArchived: includeArchived ? "true" : undefined } },
  );

  return response.data.data;
}

export async function createProject(
  data: CreateProjectData
): Promise<Project> {
  const response = await api.post("/projects", data);

  return response.data.data;
}

export async function getProjectBoard(projectId: string, includeArchived = false): Promise<ProjectBoard> {
  const response = await api.get(`/projects/${projectId}/board`, {
    params: { includeArchived: includeArchived ? "true" : undefined },
  });
  return response.data.data;
}

export async function createBoardList(
  projectId: string,
  name: string,
  position?: number,
): Promise<BoardList> {
  const response = await api.post(`/projects/${projectId}/lists`, { name, position });
  return response.data.data;
}

export async function updateBoardList(
  projectId: string,
  listId: string,
  data: { name?: string; position?: number; archived?: boolean },
): Promise<BoardList> {
  const response = await api.patch(
    `/projects/${projectId}/lists/${listId}`,
    data,
  );
  return response.data.data;
}

export async function deleteBoardList(
  projectId: string,
  listId: string,
): Promise<void> {
  await api.delete(`/projects/${projectId}/lists/${listId}`);
}

export async function updateProjectBoard(
  projectId: string,
  data: { name?: string; description?: string | null; archived?: boolean },
): Promise<Project> {
  const response = await api.patch(`/projects/${projectId}`, data);
  return response.data.data;
}

export async function deleteProjectBoard(projectId: string): Promise<void> {
  await api.delete(`/projects/${projectId}`);
}
