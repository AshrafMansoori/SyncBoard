
import api from "./api";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: string;
  listId: string;
  position: number;
  revision: number;
  assigneeId: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  assignee?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface AssignedTask extends Task {
  project: { id: string; name: string };
  list: { id: string; name: string };
}

export interface CreateTaskData {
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

export type UpdateTaskData = Partial<
  Omit<CreateTaskData, "projectId">
> & { expectedRevision?: number };

export async function getProjectTasks(
  projectId: string
): Promise<Task[]> {
  const response = await api.get(`/tasks/project/${projectId}`);
  return response.data.data;
}

export async function getAssignedTasks(): Promise<AssignedTask[]> {
  const response = await api.get("/tasks/assigned");
  return response.data.data;
}

export async function createTask(
  data: CreateTaskData
): Promise<Task> {
  const response = await api.post("/tasks", data);
  return response.data.data;
}

export async function updateTask(
  taskId: string,
  data: UpdateTaskData
): Promise<Task> {
  const response = await api.patch(`/tasks/${taskId}`, data);
  return response.data.data;
}

export async function deleteTask(taskId: string, expectedRevision?: number): Promise<void> {
  await api.delete(`/tasks/${taskId}`, { data: { expectedRevision } });
}

export async function moveTask(
  taskId: string,
  listId: string,
  position: number,
  expectedRevision: number,
): Promise<Task> {
  const response = await api.post(`/tasks/${taskId}/move`, {
    listId,
    position,
    expectedRevision,
  });
  return response.data.data;
}

export async function archiveTask(taskId: string, archived: boolean, expectedRevision?: number): Promise<Task> {
  const response = await api.patch(`/tasks/${taskId}/archive`, { archived, expectedRevision });
  return response.data.data;
}
