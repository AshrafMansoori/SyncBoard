import api from "./api";

export interface BoardLabel {
  id: string;
  projectId: string;
  name: string;
  color: string;
}

export interface ChecklistItem {
  id: string;
  taskId?: string;
  text: string;
  completed: boolean;
  position: number;
}

export interface TaskComment {
  id: string;
  taskId: string;
  content: string;
  createdAt: string;
  user: { id: string; name: string };
}

export interface BoardActivity {
  id: string;
  projectId: string;
  taskId: string | null;
  targetType: string | null;
  targetId: string | null;
  actorId: string;
  action: string;
  description: string;
  undoable: boolean;
  undoneAt: string | null;
  createdAt: string;
  actor: { id: string; name: string };
  task: { id: string; title: string } | null;
}

export interface BoardNotification {
  id: string;
  projectId: string;
  taskId: string | null;
  kind: string;
  content: string;
  readAt: string | null;
  createdAt: string;
  project: { id: string; name: string };
  task: { id: string; title: string } | null;
}

export async function getProjectLabels(projectId: string): Promise<BoardLabel[]> {
  return (await api.get(`/projects/${projectId}/labels`)).data.data;
}

export async function createProjectLabel(
  projectId: string,
  name: string,
  color = "#6366f1",
): Promise<BoardLabel> {
  return (await api.post(`/projects/${projectId}/labels`, { name, color })).data.data;
}

export async function deleteProjectLabel(projectId: string, labelId: string): Promise<void> {
  await api.delete(`/projects/${projectId}/labels/${labelId}`);
}

export async function setTaskLabels(
  taskId: string,
  labelIds: string[],
  expectedRevision: number,
): Promise<{ revision: number }> {
  const task = (await api.patch(`/tasks/${taskId}/labels`, { labelIds, expectedRevision })).data.data;
  return { revision: task.revision };
}

export async function getChecklist(taskId: string): Promise<ChecklistItem[]> {
  return (await api.get(`/tasks/${taskId}/checklist`)).data.data;
}

export async function createChecklistItem(taskId: string, text: string, expectedRevision: number): Promise<ChecklistItem> {
  return (await api.post(`/tasks/${taskId}/checklist`, { text, expectedRevision })).data.data;
}

export async function updateChecklistItem(
  taskId: string,
  itemId: string,
  data: { text?: string; completed?: boolean },
  expectedRevision: number,
): Promise<ChecklistItem> {
  return (await api.patch(`/tasks/${taskId}/checklist/${itemId}`, { ...data, expectedRevision })).data.data;
}

export async function deleteChecklistItem(taskId: string, itemId: string, expectedRevision: number): Promise<void> {
  await api.delete(`/tasks/${taskId}/checklist/${itemId}`, { data: { expectedRevision } });
}

export async function getTaskComments(taskId: string): Promise<TaskComment[]> {
  return (await api.get(`/tasks/${taskId}/comments`)).data.data;
}

export async function createTaskComment(taskId: string, content: string, expectedRevision: number): Promise<TaskComment> {
  return (await api.post(`/tasks/${taskId}/comments`, { content, expectedRevision })).data.data;
}

export async function getTaskActivity(taskId: string): Promise<BoardActivity[]> {
  return (await api.get(`/tasks/${taskId}/activity`)).data.data;
}

export async function getBoardActivity(projectId: string): Promise<BoardActivity[]> {
  return (await api.get(`/projects/${projectId}/activity`)).data.data;
}

export async function undoLastBoardAction(projectId: string): Promise<void> {
  await api.post(`/projects/${projectId}/undo`);
}

export async function updateBoardPresence(
  projectId: string,
  clientId: string,
  cardId: string | null,
  editing: boolean,
): Promise<void> {
  await api.put(`/projects/${projectId}/presence`, { clientId, cardId, editing });
}

export async function clearBoardPresence(projectId: string, clientId: string): Promise<void> {
  await api.delete(`/projects/${projectId}/presence/${clientId}`);
}

export async function getNotifications(): Promise<BoardNotification[]> {
  return (await api.get("/notifications")).data.data;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await api.patch(`/notifications/${notificationId}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post("/notifications/read-all");
}
