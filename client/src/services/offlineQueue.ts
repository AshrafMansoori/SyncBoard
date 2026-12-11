import type { CreateTaskData, UpdateTaskData } from "./task.service";
import type { BoardCard, ProjectBoard } from "./project.service";

export type OfflineMutation =
  | { kind: "create"; clientId: string; data: CreateTaskData }
  | { kind: "update"; taskId: string; data: UpdateTaskData }
  | { kind: "move"; taskId: string; listId: string; position: number; expectedRevision: number }
  | { kind: "archiveTask"; taskId: string; archived: boolean; expectedRevision: number }
  | { kind: "deleteTask"; taskId: string; expectedRevision: number }
  | { kind: "setLabels"; taskId: string; labelIds: string[]; labels: { id: string; name: string; color: string }[]; expectedRevision: number }
  | { kind: "createChecklist"; clientId: string; taskId: string; text: string; expectedRevision: number }
  | { kind: "updateChecklist"; taskId: string; itemId: string; data: { text?: string; completed?: boolean }; expectedRevision: number }
  | { kind: "deleteChecklist"; taskId: string; itemId: string; expectedRevision: number }
  | { kind: "createComment"; taskId: string; content: string; expectedRevision: number }
  | { kind: "createList"; clientId: string; projectId: string; name: string; position?: number }
  | { kind: "updateList"; projectId: string; listId: string; data: { name?: string; position?: number; archived?: boolean } }
  | { kind: "deleteList"; projectId: string; listId: string };

export interface SyncQueueResult {
  remaining: OfflineMutation[];
  synced: number;
  conflictIndex: number | null;
  failed: boolean;
}

export interface SyncMutationResult {
  id?: string;
  revision?: number;
}

function isOfflineMutation(value: unknown): value is OfflineMutation {
  if (!value || typeof value !== "object") return false;
  const mutation = value as Record<string, unknown>;
  if (mutation.kind === "create") {
    return typeof mutation.clientId === "string" &&
      !!mutation.data && typeof mutation.data === "object" &&
      typeof (mutation.data as Record<string, unknown>).projectId === "string" &&
      typeof (mutation.data as Record<string, unknown>).title === "string";
  }
  if (mutation.kind === "update") {
    return typeof mutation.taskId === "string" &&
      !!mutation.data && typeof mutation.data === "object";
  }
  if (mutation.kind === "move") {
    return typeof mutation.taskId === "string" &&
      typeof mutation.listId === "string" &&
      Number.isInteger(mutation.position) &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "archiveTask") {
    return typeof mutation.taskId === "string" &&
      typeof mutation.archived === "boolean" &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "deleteTask") {
    return typeof mutation.taskId === "string" && Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "setLabels") {
    return typeof mutation.taskId === "string" &&
      Array.isArray(mutation.labelIds) &&
      Array.isArray(mutation.labels) &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "createChecklist") {
    return typeof mutation.clientId === "string" &&
      typeof mutation.taskId === "string" &&
      typeof mutation.text === "string" &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "updateChecklist") {
    return typeof mutation.taskId === "string" &&
      typeof mutation.itemId === "string" &&
      !!mutation.data && typeof mutation.data === "object" &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "deleteChecklist") {
    return typeof mutation.taskId === "string" &&
      typeof mutation.itemId === "string" &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "createComment") {
    return typeof mutation.taskId === "string" &&
      typeof mutation.content === "string" &&
      Number.isInteger(mutation.expectedRevision);
  }
  if (mutation.kind === "createList") {
    return typeof mutation.clientId === "string" &&
      typeof mutation.projectId === "string" &&
      typeof mutation.name === "string" &&
      (mutation.position === undefined || Number.isInteger(mutation.position));
  }
  if (mutation.kind === "deleteList") {
    return typeof mutation.projectId === "string" && typeof mutation.listId === "string";
  }
  return mutation.kind === "updateList" &&
    typeof mutation.projectId === "string" &&
    typeof mutation.listId === "string" &&
    !!mutation.data && typeof mutation.data === "object";
}

export function readOfflineQueue(storage: Storage, key: string): OfflineMutation[] {
  const saved = storage.getItem(key);
  if (!saved) return [];
  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || parsed.some((item) => !isOfflineMutation(item))) {
    throw new Error("Saved offline changes are invalid and cannot be loaded safely.");
  }
  return parsed;
}

export function writeOfflineQueue(
  storage: Storage,
  key: string,
  queue: OfflineMutation[],
) {
  storage.setItem(key, JSON.stringify(queue));
}

export function enqueueOfflineMutation(
  queue: OfflineMutation[],
  mutation: OfflineMutation,
): OfflineMutation[] {
  if (mutation.kind === "deleteTask") {
    const pendingCreate = queue.some((item) => item.kind === "create" && item.clientId === mutation.taskId);
    if (pendingCreate) {
      return queue.filter((item) =>
        !((item.kind === "create" && item.clientId === mutation.taskId) ||
          (("taskId" in item) && item.taskId === mutation.taskId)),
      );
    }
  }
  if (mutation.kind === "deleteList") {
    const pendingCreate = queue.some((item) => item.kind === "createList" && item.clientId === mutation.listId);
    if (pendingCreate) {
      return queue.filter((item) =>
        !((item.kind === "createList" && item.clientId === mutation.listId) ||
          (item.kind === "updateList" && item.listId === mutation.listId)),
      );
    }
  }
  if (mutation.kind === "updateList") {
    const pendingCreate = queue.find(
      (item) => item.kind === "createList" && item.clientId === mutation.listId,
    );
    if (pendingCreate?.kind === "createList" && mutation.data.archived === undefined) {
      pendingCreate.name = mutation.data.name ?? pendingCreate.name;
      pendingCreate.position = mutation.data.position ?? pendingCreate.position;
      return [...queue];
    }
  }
  if (mutation.kind === "update" || mutation.kind === "move") {
    const pendingCreate = queue.find(
      (item) => item.kind === "create" && item.clientId === mutation.taskId,
    );
    if (pendingCreate?.kind === "create") {
      if (mutation.kind === "update") {
        pendingCreate.data = { ...pendingCreate.data, ...mutation.data };
      } else {
        pendingCreate.data = {
          ...pendingCreate.data,
          listId: mutation.listId,
          position: mutation.position,
        };
      }
      return [...queue];
    }
    if (mutation.kind === "update") {
      const previousUpdate = [...queue].reverse().find(
        (item) => item.kind === "update" && item.taskId === mutation.taskId,
      );
      if (previousUpdate?.kind === "update") {
        previousUpdate.data = {
          ...previousUpdate.data,
          ...mutation.data,
          expectedRevision: previousUpdate.data.expectedRevision,
        };
        return [...queue];
      }
    } else {
      const previousMove = [...queue].reverse().find(
        (item) => item.kind === "move" && item.taskId === mutation.taskId,
      );
      if (previousMove?.kind === "move") {
        previousMove.listId = mutation.listId;
        previousMove.position = mutation.position;
        return [...queue];
      }
    }
  }
  return [...queue, mutation];
}

export function applyOfflineMutations(
  board: ProjectBoard,
  queue: OfflineMutation[],
): ProjectBoard {
  let result: ProjectBoard = {
    ...board,
    lists: board.lists.map((list) => ({ ...list, tasks: [...list.tasks] })),
  };
  for (const [index, mutation] of queue.entries()) {
    if (mutation.kind === "create") {
      if (result.lists.some((list) => list.tasks.some((card) => card.id === mutation.clientId))) continue;
      const listId = mutation.data.listId ?? result.lists[0]?.id;
      if (!listId) continue;
      const list = result.lists.find((item) => item.id === listId);
      if (!list) continue;
      const now = new Date().toISOString();
      const card: BoardCard = {
        id: mutation.clientId,
        title: mutation.data.title,
        description: mutation.data.description ?? null,
        status: mutation.data.status ?? "TODO",
        priority: mutation.data.priority ?? "MEDIUM",
        projectId: mutation.data.projectId,
        listId,
        position: mutation.data.position ?? list.tasks.length,
        revision: 0,
        assigneeId: mutation.data.assigneeId ?? null,
        dueDate: mutation.data.dueDate ?? null,
        createdAt: now,
        updatedAt: now,
        assignee: null,
      };
      const tasks = [...list.tasks];
      tasks.splice(Math.min(card.position, tasks.length), 0, card);
      result = {
        ...result,
        lists: result.lists.map((item) => item.id === listId
          ? { ...item, tasks: tasks.map((task, position) => ({ ...task, position })) }
          : item),
      };
    } else if (mutation.kind === "update") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                ...mutation.data,
                revision: card.revision + (card.id.startsWith("offline-") ? 0 : 1),
                updatedAt: new Date().toISOString(),
              }
            : card),
        })),
      };
    } else if (mutation.kind === "move") {
      const source = result.lists.find((list) => list.tasks.some((card) => card.id === mutation.taskId));
      const destination = result.lists.find((list) => list.id === mutation.listId);
      const card = source?.tasks.find((item) => item.id === mutation.taskId);
      if (!source || !destination || !card) continue;
      const sourceTasks = source.tasks.filter((item) => item.id !== mutation.taskId);
      const destinationTasks = source.id === destination.id ? sourceTasks : [...destination.tasks];
      const position = Math.min(mutation.position, destinationTasks.length);
      destinationTasks.splice(position, 0, {
        ...card,
        listId: destination.id,
        position,
        revision: card.revision + (card.id.startsWith("offline-") ? 0 : 1),
      });
      result = {
        ...result,
        lists: result.lists.map((list) => {
          const tasks = list.id === destination.id
            ? destinationTasks
            : list.id === source.id
              ? sourceTasks
              : list.tasks;
          return { ...list, tasks: tasks.map((task, index) => ({ ...task, position: index })) };
        }),
      };
    } else if (mutation.kind === "archiveTask") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                archivedAt: mutation.archived ? new Date().toISOString() : null,
                revision: card.revision + 1,
              }
            : card),
        })),
      };
    } else if (mutation.kind === "deleteTask") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks
            .filter((card) => card.id !== mutation.taskId)
            .map((card, position) => ({ ...card, position })),
        })),
      };
    } else if (mutation.kind === "setLabels") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                labels: mutation.labels.map((label) => ({ label })),
                revision: card.revision + 1,
              }
            : card),
        })),
      };
    } else if (mutation.kind === "createChecklist") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                revision: card.revision + 1,
                checklistItems: [...(card.checklistItems ?? []), {
                  id: mutation.clientId,
                  taskId: card.id,
                  text: mutation.text,
                  completed: false,
                  position: card.checklistItems?.length ?? 0,
                }],
              }
            : card),
        })),
      };
    } else if (mutation.kind === "updateChecklist") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                revision: card.revision + 1,
                checklistItems: (card.checklistItems ?? []).map((item) =>
                  item.id === mutation.itemId ? { ...item, ...mutation.data } : item,
                ),
              }
            : card),
        })),
      };
    } else if (mutation.kind === "deleteChecklist") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                revision: card.revision + 1,
                checklistItems: (card.checklistItems ?? [])
                  .filter((item) => item.id !== mutation.itemId)
                  .map((item, position) => ({ ...item, position })),
              }
            : card),
        })),
      };
    } else if (mutation.kind === "createComment") {
      result = {
        ...result,
        lists: result.lists.map((list) => ({
          ...list,
          tasks: list.tasks.map((card) => card.id === mutation.taskId
            ? {
                ...card,
                revision: card.revision + 1,
                comments: [...(card.comments ?? []), {
                  id: `offline-comment-${index}`,
                  taskId: card.id,
                  content: mutation.content,
                  createdAt: new Date().toISOString(),
                  user: { id: "local", name: "You" },
                }],
              }
            : card),
        })),
      };
    } else if (mutation.kind === "createList") {
      if (result.lists.some((list) => list.id === mutation.clientId)) continue;
      result = {
        ...result,
        lists: [...result.lists, {
          id: mutation.clientId,
          name: mutation.name,
          projectId: mutation.projectId,
          position: mutation.position ?? result.lists.length,
          tasks: [],
        }],
      };
    } else if (mutation.kind === "deleteList") {
      result = { ...result, lists: result.lists.filter((list) => list.id !== mutation.listId) };
    } else if (mutation.kind === "updateList") {
      result = {
        ...result,
        lists: result.lists.map((list) => list.id === mutation.listId
          ? {
              ...list,
              name: mutation.data.name ?? list.name,
              position: mutation.data.position ?? list.position,
              archivedAt: mutation.data.archived === undefined
                ? list.archivedAt
                : mutation.data.archived ? new Date().toISOString() : null,
            }
          : list),
      };
      if (mutation.data.position !== undefined) {
        const lists = [...result.lists];
        const from = lists.findIndex((list) => list.id === mutation.listId);
        const [list] = lists.splice(from, 1);
        if (list) lists.splice(Math.min(mutation.data.position, lists.length), 0, list);
        result = { ...result, lists: lists.map((item, position) => ({ ...item, position })) };
      }
    }
  }
  return result;
}

export async function syncOfflineQueue(
  queue: OfflineMutation[],
  send: (mutation: OfflineMutation) => Promise<SyncMutationResult | void>,
): Promise<SyncQueueResult> {
  const idMap = new Map<string, string>();
  const listIdMap = new Map<string, string>();
  const checklistIdMap = new Map<string, string>();
  const revisionMap = new Map<string, number>();
  for (let index = 0; index < queue.length; index += 1) {
    const mutation = queue[index];
    if (!mutation) continue;
    const mapped: OfflineMutation =
      mutation.kind === "create"
        ? {
            ...mutation,
            data: {
              ...mutation.data,
              listId: mutation.data.listId
                ? listIdMap.get(mutation.data.listId) ?? mutation.data.listId
                : undefined,
            },
          }
        : mutation.kind === "createList"
          ? mutation
          : mutation.kind === "deleteList"
            ? { ...mutation, listId: listIdMap.get(mutation.listId) ?? mutation.listId }
          : mutation.kind === "updateList"
            ? {
                ...mutation,
                listId: listIdMap.get(mutation.listId) ?? mutation.listId,
              }
            : mutation.kind === "update"
              ? {
                  ...mutation,
                  taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                  data: {
                    ...mutation.data,
                    expectedRevision:
                      revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ??
                      mutation.data.expectedRevision,
                  },
                }
              : mutation.kind === "move"
                ? {
                  ...mutation,
                  taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                  listId: listIdMap.get(mutation.listId) ?? mutation.listId,
                  expectedRevision:
                    revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ??
                    mutation.expectedRevision,
                }
                : mutation.kind === "archiveTask"
                  ? {
                      ...mutation,
                      taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                      expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                    }
                  : mutation.kind === "deleteTask"
                    ? {
                        ...mutation,
                        taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                        expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                      }
                    : mutation.kind === "setLabels"
                      ? {
                          ...mutation,
                          taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                          expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                        }
                      : mutation.kind === "createChecklist"
                        ? {
                            ...mutation,
                            taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                            expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                          }
                        : mutation.kind === "updateChecklist"
                          ? {
                              ...mutation,
                              taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                              itemId: checklistIdMap.get(mutation.itemId) ?? mutation.itemId,
                              expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                            }
                          : mutation.kind === "deleteChecklist"
                            ? {
                                ...mutation,
                                taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                                itemId: checklistIdMap.get(mutation.itemId) ?? mutation.itemId,
                                expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                              }
                            : mutation.kind === "createComment"
                              ? {
                                  ...mutation,
                                  taskId: idMap.get(mutation.taskId) ?? mutation.taskId,
                                  expectedRevision: revisionMap.get(idMap.get(mutation.taskId) ?? mutation.taskId) ?? mutation.expectedRevision,
                                }
                              : mutation;
    try {
      const result = await send(mapped);
      if ((mutation.kind === "create" || mutation.kind === "createList") && result?.id) {
        if (mutation.kind === "create") {
          idMap.set(mutation.clientId, result.id);
          if (result.revision !== undefined) revisionMap.set(result.id, result.revision);
        } else {
          listIdMap.set(mutation.clientId, result.id);
        }
      }
      if ((mutation.kind === "update" || mutation.kind === "move") && result?.revision !== undefined) {
        const realTaskId = idMap.get(mutation.taskId) ?? mutation.taskId;
        revisionMap.set(realTaskId, result.revision);
      }
      if (mutation.kind === "archiveTask" && result?.revision !== undefined) {
        revisionMap.set(idMap.get(mutation.taskId) ?? mutation.taskId, result.revision);
      }
      if (mutation.kind === "createChecklist") {
        const realTaskId = idMap.get(mutation.taskId) ?? mutation.taskId;
        if (result?.id) checklistIdMap.set(mutation.clientId, result.id);
        if (result?.revision !== undefined) revisionMap.set(realTaskId, result.revision);
      }
      if (
        (mutation.kind === "setLabels" ||
          mutation.kind === "updateChecklist" ||
          mutation.kind === "deleteChecklist" ||
          mutation.kind === "createComment" ||
          mutation.kind === "deleteTask") &&
        result?.revision !== undefined
      ) {
        revisionMap.set(idMap.get(mutation.taskId) ?? mutation.taskId, result.revision);
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      return {
        remaining: queue.slice(index),
        synced: index,
        conflictIndex: status === 409 ? index : null,
        failed: true,
      };
    }
  }
  return { remaining: [], synced: queue.length, conflictIndex: null, failed: false };
}
