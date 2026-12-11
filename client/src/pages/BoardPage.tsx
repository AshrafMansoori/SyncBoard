import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Activity,
  Archive,
  Bell,
  CalendarDays,
  CheckSquare,
  Circle,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Signal,
  SignalZero,
  Tag,
  Trash2,
  Undo2,
  UsersRound,
  X,
} from "lucide-react";
import { isAxiosError } from "axios";
import {
  createBoardList,
  deleteBoardList,
  getProjectBoard,
  updateBoardList,
  type BoardCard,
  type BoardList,
  type ProjectBoard,
} from "../services/project.service";
import {
  archiveTask,
  createTask,
  deleteTask,
  moveTask,
  updateTask,
  type TaskPriority,
} from "../services/task.service";
import {
  applyOfflineMutations,
  enqueueOfflineMutation,
  readOfflineQueue,
  syncOfflineQueue,
  writeOfflineQueue,
  type OfflineMutation,
} from "../services/offlineQueue";
import useAuthStore from "../store/auth.store";
import {
  getWorkspaceMembers,
  type WorkspaceMember,
} from "../services/workspace.service";
import {
  createChecklistItem,
  createProjectLabel,
  createTaskComment,
  clearBoardPresence,
  deleteChecklistItem,
  getBoardActivity,
  getChecklist,
  getNotifications,
  getProjectLabels,
  getTaskActivity,
  getTaskComments,
  markAllNotificationsRead,
  markNotificationRead,
  setTaskLabels,
  undoLastBoardAction,
  updateBoardPresence,
  updateChecklistItem,
  type BoardActivity,
  type BoardLabel,
  type BoardNotification,
  type ChecklistItem,
  type TaskComment,
} from "../services/collaboration.service";

type ConnectionState = "connecting" | "online" | "reconnecting" | "offline" | "syncing";
type PresenceViewer = { id: string; userId?: string; name: string; cardId?: string | null; editing?: boolean };

function isProjectBoard(value: unknown): value is ProjectBoard {
  return Boolean(
    value &&
    typeof value === "object" &&
    "id" in value &&
    typeof value.id === "string" &&
    "lists" in value &&
    Array.isArray(value.lists),
  );
}

function isNetworkFailure(error: unknown) {
  return !navigator.onLine || (isAxiosError(error) && !error.response);
}

function renderBasicFormatting(text: string) {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  return text.split(pattern).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index} className="rounded bg-slate-100 px-1">{part.slice(1, -1)}</code>;
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (link) {
      return <a key={index} href={link[2]} target="_blank" rel="noreferrer" className="text-indigo-600 underline">{link[1]}</a>;
    }
    return <span key={index}>{part}</span>;
  });
}

function BoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const queueKey = projectId && user?.id
    ? `syncboard:offline:${user.id}:${projectId}`
    : null;
  const boardCacheKey = projectId && user?.id
    ? `syncboard:board:${user.id}:${projectId}`
    : null;
  const [board, setBoard] = useState<ProjectBoard | null>(null);
  const [viewers, setViewers] = useState<PresenceViewer[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [projectLabels, setProjectLabels] = useState<BoardLabel[]>([]);
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [cardActivity, setCardActivity] = useState<BoardActivity[]>([]);
  const [boardActivity, setBoardActivity] = useState<BoardActivity[]>([]);
  const [notifications, setNotifications] = useState<BoardNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [checklistText, setChecklistText] = useState("");
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [cardDraft, setCardDraft] = useState<BoardCard | null>(null);
  const [newCardList, setNewCardList] = useState<string | null>(null);
  const [newListOpen, setNewListOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingLabel, setCreatingLabel] = useState(false);
  const [cardTitle, setCardTitle] = useState("");
  const [cardDescription, setCardDescription] = useState("");
  const [cardPriority, setCardPriority] = useState<TaskPriority>("MEDIUM");
  const [cardAssigneeId, setCardAssigneeId] = useState("");
  const [cardDueDate, setCardDueDate] = useState("");
  const [newListName, setNewListName] = useState("");
  const [offlineQueue, setOfflineQueue] = useState<OfflineMutation[]>([]);
  const [conflictPending, setConflictPending] = useState(false);
  const [presenceClientId] = useState(() => {
    try {
      const saved = window.sessionStorage.getItem("syncboard:presence-client-id");
      if (saved) return saved;
      const created = crypto.randomUUID();
      window.sessionStorage.setItem("syncboard:presence-client-id", created);
      return created;
    } catch (storageError) {
      console.error("Could not persist tab presence identifier", storageError);
      return crypto.randomUUID();
    }
  });
  const dragItem = useRef<{ type: "card" | "list"; id: string } | null>(null);
  const offlineQueueRef = useRef<OfflineMutation[]>([]);
  const presenceTimer = useRef<number | null>(null);
  const cacheWriteFailed = useRef(false);
  const canEdit = board?.currentRole !== "VIEWER" && !board?.archivedAt;
  const editingCardId = cardDraft?.id;

  useEffect(() => {
    if (!queueKey || !boardCacheKey) return;
    const timer = window.setTimeout(() => {
      try {
        const savedQueue = readOfflineQueue(window.localStorage, queueKey);
        offlineQueueRef.current = savedQueue;
        setOfflineQueue(savedQueue);
      } catch (storageError) {
        console.error("Could not read saved offline changes", storageError);
        setError("Saved offline changes could not be read. They have not been discarded.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [queueKey, boardCacheKey]);

  useEffect(() => {
    if (!board || !boardCacheKey) return;
    try {
      window.localStorage.setItem(boardCacheKey, JSON.stringify(board));
      cacheWriteFailed.current = false;
    } catch (cacheError) {
      console.error("Could not persist the latest board copy", cacheError);
      if (!cacheWriteFailed.current) {
        cacheWriteFailed.current = true;
        setError("This browser could not save the latest board copy for offline use.");
      }
    }
  }, [board, boardCacheKey]);

  function persistOfflineMutation(mutation: OfflineMutation) {
    if (!queueKey) throw new Error("Offline changes require a signed-in user.");
    const nextQueue = enqueueOfflineMutation(offlineQueueRef.current, mutation);
    writeOfflineQueue(window.localStorage, queueKey, nextQueue);
    offlineQueueRef.current = nextQueue;
    setOfflineQueue(nextQueue);
    setConnection(navigator.onLine ? "reconnecting" : "offline");
  }

  const loadBoard = useCallback(async () => {
    if (!projectId) return;
    try {
      const currentBoard = await getProjectBoard(projectId, showArchived);
      const visibleBoard = applyOfflineMutations(currentBoard, offlineQueueRef.current);
      setBoard(visibleBoard);
      let cacheFailed = false;
      if (boardCacheKey) {
        try {
          window.localStorage.setItem(boardCacheKey, JSON.stringify(visibleBoard));
        } catch (cacheError) {
          console.error("Could not cache the board for offline use", cacheError);
          cacheFailed = true;
          setError("Board loaded, but this browser could not save an offline copy.");
        }
      }
      if (offlineQueueRef.current.length === 0 && !cacheFailed) setError("");
      setLoading(false);
      setConnection((current) => navigator.onLine
        ? current === "offline" ? "reconnecting" : current
        : "offline");
    } catch (loadError) {
      console.error("Could not load board", loadError);
      setLoading(false);
      setConnection(navigator.onLine ? "reconnecting" : "offline");
      if (boardCacheKey) {
        try {
          const cached = window.localStorage.getItem(boardCacheKey);
          if (cached) {
            const parsed: unknown = JSON.parse(cached);
            if (isProjectBoard(parsed)) {
              setBoard(applyOfflineMutations(parsed, offlineQueueRef.current));
              setError("You're viewing the saved board copy. Offline changes will sync when reconnected.");
              setConnection("offline");
              return;
            }
          }
        } catch (cacheError) {
          console.error("Could not load the saved board copy", cacheError);
        }
      }
      setError("We couldn't load the latest board. Check your connection and retry.");
    }
  }, [boardCacheKey, projectId, showArchived]);

  const refreshCollaboration = useCallback(async () => {
    if (!projectId || !navigator.onLine) return;
    try {
      const [labels, activity, userNotifications] = await Promise.all([
        getProjectLabels(projectId),
        getBoardActivity(projectId),
        getNotifications(),
      ]);
      setProjectLabels(labels);
      setBoardActivity(activity);
      setNotifications(userNotifications);
    } catch (collaborationError) {
      console.error("Could not refresh board collaboration data", collaborationError);
      setError("Some board collaboration data could not be refreshed.");
    }
  }, [projectId]);

  const flushOfflineQueue = useCallback(async () => {
    if (!queueKey || offlineQueue.length === 0 || !navigator.onLine || conflictPending) return;
    setConnection("syncing");
    try {
      const result = await syncOfflineQueue(offlineQueue, async (mutation) => {
        switch (mutation.kind) {
          case "create":
            {
              const task = await createTask(mutation.data);
              return { id: task.id, revision: task.revision };
            }
          case "update":
            {
              const task = await updateTask(mutation.taskId, mutation.data);
              return { revision: task.revision };
            }
          case "move":
            {
              const task = await moveTask(
              mutation.taskId,
              mutation.listId,
              mutation.position,
              mutation.expectedRevision,
              );
              return { revision: task.revision };
            }
          case "archiveTask":
            {
              const task = await archiveTask(mutation.taskId, mutation.archived, mutation.expectedRevision);
              return { revision: task.revision };
            }
          case "deleteTask":
            await deleteTask(mutation.taskId, mutation.expectedRevision);
            return;
          case "setLabels":
            return await setTaskLabels(mutation.taskId, mutation.labelIds, mutation.expectedRevision);
          case "createChecklist":
            {
              const item = await createChecklistItem(mutation.taskId, mutation.text, mutation.expectedRevision);
              return { id: item.id, revision: mutation.expectedRevision + 1 };
            }
          case "updateChecklist":
            await updateChecklistItem(mutation.taskId, mutation.itemId, mutation.data, mutation.expectedRevision);
            return { revision: mutation.expectedRevision + 1 };
          case "deleteChecklist":
            await deleteChecklistItem(mutation.taskId, mutation.itemId, mutation.expectedRevision);
            return { revision: mutation.expectedRevision + 1 };
          case "createComment":
            await createTaskComment(mutation.taskId, mutation.content, mutation.expectedRevision);
            return { revision: mutation.expectedRevision + 1 };
          case "createList":
            return { id: (await createBoardList(mutation.projectId, mutation.name, mutation.position)).id };
          case "updateList":
            await updateBoardList(mutation.projectId, mutation.listId, mutation.data);
            return;
          case "deleteList":
            await deleteBoardList(mutation.projectId, mutation.listId);
            return;
        }
      });
      writeOfflineQueue(window.localStorage, queueKey, result.remaining);
      offlineQueueRef.current = result.remaining;
      setOfflineQueue(result.remaining);
      if (result.conflictIndex !== null) {
        setConflictPending(true);
        setConnection("online");
        await loadBoard();
        setError("An offline change conflicts with a newer change. Keep your version or discard the pending offline changes.");
        return;
      }
      if (result.failed) {
        setError("Some offline changes are still queued because the server is unavailable.");
        setConnection(navigator.onLine ? "reconnecting" : "offline");
        return;
      }
      setConflictPending(false);
      setError("");
      setConnection("online");
      await loadBoard();
    } catch (syncError) {
      console.error("Could not save queued offline changes", syncError);
      setError("Could not update the local sync queue. Your saved changes remain on this device.");
      setConnection("reconnecting");
    }
  }, [conflictPending, loadBoard, offlineQueue, queueKey]);

  function keepOfflineChanges() {
    const pending = offlineQueue[0];
    if (!pending || !board) return;
    const currentCards = board.lists.flatMap((list) => list.tasks);
    let updated = pending;
    if (pending.kind === "update" || pending.kind === "move" || pending.kind === "archiveTask" || pending.kind === "deleteTask") {
      const currentCard = currentCards.find((card) => card.id === pending.taskId);
      if (!currentCard) {
        setError("The card was deleted by another user. Discard the pending changes to continue.");
        return;
      }
      updated = pending.kind === "update"
        ? { ...pending, data: { ...pending.data, expectedRevision: currentCard.revision } }
        : { ...pending, expectedRevision: currentCard.revision };
    }
    const nextQueue = [updated, ...offlineQueue.slice(1)];
    try {
      if (!queueKey) throw new Error("Offline queue is unavailable.");
      writeOfflineQueue(window.localStorage, queueKey, nextQueue);
      offlineQueueRef.current = nextQueue;
      setOfflineQueue(nextQueue);
      setConflictPending(false);
      setError("");
      setConnection("online");
    } catch (storageError) {
      console.error("Could not update the offline conflict", storageError);
      setError("Could not save your conflict choice. The pending changes are unchanged.");
    }
  }

  function discardOfflineChanges() {
    try {
      if (!queueKey) throw new Error("Offline queue is unavailable.");
      writeOfflineQueue(window.localStorage, queueKey, []);
      offlineQueueRef.current = [];
      setOfflineQueue([]);
      setConflictPending(false);
      setError("");
      void loadBoard();
    } catch (storageError) {
      console.error("Could not discard the offline queue", storageError);
      setError("Could not discard the queued changes.");
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void loadBoard(), 0);
    return () => window.clearTimeout(timer);
  }, [loadBoard]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshCollaboration(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshCollaboration]);

  useEffect(() => {
    const timer = window.setInterval(() => void refreshCollaboration(), 30_000);
    return () => window.clearInterval(timer);
  }, [refreshCollaboration]);

  const workspaceId = board?.workspaceId;
  useEffect(() => {
    if (!workspaceId) return;
    const timer = window.setTimeout(() => {
      void getWorkspaceMembers(workspaceId)
        .then(setWorkspaceMembers)
        .catch((membersError) => {
          console.error("Could not load board members", membersError);
          setError("Board members could not be loaded, so assignment controls are unavailable.");
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [workspaceId]);

  useEffect(() => {
    if (connection !== "online" || offlineQueue.length === 0 || conflictPending) return;
    const timer = window.setTimeout(() => void flushOfflineQueue(), 0);
    return () => window.clearTimeout(timer);
  }, [connection, conflictPending, flushOfflineQueue, offlineQueue.length]);

  const activeBoardId = board?.id;
  useEffect(() => {
    if (!projectId || !activeBoardId) return;
    const eventSource = new EventSource(
      `${import.meta.env.VITE_API_URL || "http://localhost:5000/api"}/projects/${projectId}/events`,
      { withCredentials: true },
    );
    eventSource.onopen = () => setConnection("online");
    eventSource.onerror = () => {
      setConnection(navigator.onLine ? "reconnecting" : "offline");
    };
    eventSource.addEventListener("board.changed", () => {
      void loadBoard();
      void refreshCollaboration();
    });
    eventSource.addEventListener("presence.changed", (event) => {
      const data = JSON.parse((event as MessageEvent<string>).data) as {
        viewers: PresenceViewer[];
      };
      setViewers(data.viewers);
    });
    eventSource.addEventListener("access.revoked", () => {
      eventSource.close();
      try {
        if (queueKey) window.localStorage.removeItem(queueKey);
        if (boardCacheKey) window.localStorage.removeItem(boardCacheKey);
        offlineQueueRef.current = [];
        setOfflineQueue([]);
      } catch (storageError) {
        console.error("Could not clear board data after access was revoked", storageError);
      }
      navigate("/projects", { replace: true });
    });
    return () => eventSource.close();
  }, [projectId, activeBoardId, boardCacheKey, loadBoard, navigate, queueKey, refreshCollaboration]);

  useEffect(() => {
    const onOffline = () => setConnection("offline");
    const onOnline = () => {
      setConnection("reconnecting");
      void loadBoard();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [loadBoard]);

  useEffect(() => {
    if (!projectId) return;
    const cardId = canEdit && editingCardId && !editingCardId.startsWith("offline-") ? editingCardId : null;
    const publish = () => {
      void updateBoardPresence(projectId, presenceClientId, cardId, Boolean(cardId)).catch((presenceError) => {
        console.error("Could not update board presence", presenceError);
      });
    };
    publish();
    presenceTimer.current = window.setInterval(publish, 15_000);
    return () => {
      if (presenceTimer.current !== null) window.clearInterval(presenceTimer.current);
      presenceTimer.current = null;
    };
  }, [projectId, editingCardId, canEdit, presenceClientId]);

  useEffect(() => {
    if (!projectId) return;
    return () => {
      void clearBoardPresence(projectId, presenceClientId).catch((presenceError) => {
        console.error("Could not clear board presence", presenceError);
      });
    };
  }, [projectId, presenceClientId]);

  const canDrag = Boolean(
    canEdit &&
    !search &&
    filter === "all" &&
    assigneeFilter === "all" &&
    labelFilter === "all" &&
    !showArchived,
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(today);
  endOfWeek.setDate(today.getDate() + ((7 - today.getDay()) % 7));
  endOfWeek.setHours(23, 59, 59, 999);
  const latestOwnAction = boardActivity.find((item) => item.actorId === user?.id);
  const uniqueViewers = [...new Map(viewers.map((viewer) => [viewer.userId ?? viewer.id, viewer])).values()];

  function openNewCard(listId: string) {
    setNewCardList(listId);
    setCardDraft(null);
    setCardTitle("");
    setCardDescription("");
    setCardPriority("MEDIUM");
    setCardAssigneeId("");
    setCardDueDate("");
    setSelectedLabelIds([]);
    setChecklist([]);
    setComments([]);
    setCardActivity([]);
  }

  function openCard(card: BoardCard) {
    setNewCardList(null);
    setCardDraft(card);
    setCardTitle(card.title);
    setCardDescription(card.description ?? "");
    setCardPriority(card.priority);
    setCardAssigneeId(card.assigneeId ?? "");
    setCardDueDate(card.dueDate?.slice(0, 10) ?? "");
    setSelectedLabelIds(card.labels?.map(({ label }) => label.id) ?? []);
    setChecklist(card.checklistItems ?? []);
    setComments(card.comments ?? []);
    setCardActivity(boardActivity.filter((item) => item.taskId === card.id));
    if (!navigator.onLine || card.id.startsWith("offline-")) return;
    if (!card.id.startsWith("offline-")) {
      void Promise.all([
        getChecklist(card.id),
        getTaskComments(card.id),
        getTaskActivity(card.id),
      ]).then(([items, cardComments, history]) => {
        setChecklist(items);
        setComments(cardComments);
        setCardActivity(history);
        setBoard((current) => {
          if (!current) return current;
          const updated = {
            ...current,
            lists: current.lists.map((list) => ({
              ...list,
              tasks: list.tasks.map((entry) => entry.id === card.id
                ? { ...entry, checklistItems: items, comments: cardComments }
                : entry),
            })),
          };
          try {
            if (boardCacheKey) window.localStorage.setItem(boardCacheKey, JSON.stringify(updated));
          } catch (cacheError) {
            console.error("Could not save card details for offline use", cacheError);
          }
          return updated;
        });
      }).catch((detailError) => {
        console.error("Could not load card details", detailError);
        setError("Card details could not be loaded. Reopen the card to retry.");
      });
    }
  }

  function queueLocalCardCreate(listId: string, data: Parameters<typeof createTask>[0]) {
    const clientId = `offline-${crypto.randomUUID()}`;
    persistOfflineMutation({ kind: "create", clientId, data });
    const now = new Date().toISOString();
    const localCard: BoardCard = {
      id: clientId,
      title: data.title,
      description: data.description || null,
      status: data.status ?? "TODO",
      priority: data.priority ?? "MEDIUM",
      projectId: data.projectId,
      listId,
      position: data.position ?? 0,
      revision: 0,
      assigneeId: data.assigneeId ?? null,
      dueDate: data.dueDate ?? null,
      createdAt: now,
      updatedAt: now,
      assignee: data.assigneeId
        ? workspaceMembers.find((member) => member.userId === data.assigneeId)?.user ?? null
        : null,
    };
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => list.id === listId
        ? {
            ...list,
            tasks: [...list.tasks, localCard].map((card, position) => ({ ...card, position })),
          }
        : list),
    } : current);
    return clientId;
  }

  function queueLocalTaskLabels(taskId: string, labelIds: string[], expectedRevision: number) {
    const labels = projectLabels.filter((label) => labelIds.includes(label.id));
    persistOfflineMutation({ kind: "setLabels", taskId, labelIds, labels, expectedRevision });
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => ({
        ...list,
        tasks: list.tasks.map((card) => card.id === taskId
          ? { ...card, labels: labels.map((label) => ({ label })), revision: card.revision + 1 }
          : card),
      })),
    } : current);
  }

  function patchLocalCard(cardId: string, update: (card: BoardCard) => BoardCard) {
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => ({
        ...list,
        tasks: list.tasks.map((card) => card.id === cardId ? update(card) : card),
      })),
    } : current);
  }

  function bumpCardDraftRevision(taskId: string) {
    setCardDraft((current) => current?.id === taskId
      ? { ...current, revision: current.revision + 1 }
      : current);
  }

  function queueLocalCardUpdate(cardId: string, data: Parameters<typeof updateTask>[1]) {
    persistOfflineMutation({ kind: "update", taskId: cardId, data });
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => ({
        ...list,
        tasks: list.tasks.map((card) => card.id === cardId
          ? {
              ...card,
              ...data,
              revision: card.revision + (cardId.startsWith("offline-") ? 0 : 1),
              assignee: data.assigneeId === undefined
                ? card.assignee
                : data.assigneeId
                  ? workspaceMembers.find((member) => member.userId === data.assigneeId)?.user ?? null
                  : null,
              updatedAt: new Date().toISOString(),
            }
          : card),
      })),
    } : current);
  }

  function queueLocalCardMove(cardId: string, destinationListId: string, position: number) {
    const card = board?.lists.flatMap((list) => list.tasks).find((item) => item.id === cardId);
    const destination = board?.lists.find((list) => list.id === destinationListId);
    if (!card || card.archivedAt || !destination || destination.archivedAt) return;
    persistOfflineMutation({
      kind: "move",
      taskId: cardId,
      listId: destinationListId,
      position,
      expectedRevision: card.revision,
    });
    setBoard((current) => {
      if (!current) return current;
      const source = current.lists.find((list) => list.id === card.listId);
      const targetList = current.lists.find((list) => list.id === destinationListId);
      if (!source || !targetList) return current;
      const sourceTasks = source.tasks.filter((item) => item.id !== cardId);
      const destinationTasks = source.id === targetList.id
        ? sourceTasks
        : [...targetList.tasks];
      const target = Math.min(position, destinationTasks.length);
      destinationTasks.splice(target, 0, {
        ...card,
        listId: targetList.id,
        position: target,
        revision: card.revision + (cardId.startsWith("offline-") ? 0 : 1),
      });
      return {
        ...current,
        lists: current.lists.map((list) => {
          const tasks = list.id === targetList.id
            ? destinationTasks
            : list.id === source.id
              ? sourceTasks
              : list.tasks;
          return {
            ...list,
            tasks: tasks.map((item, index) => ({ ...item, position: index })),
          };
        }),
      };
    });
  }

  function queueLocalCardArchive(card: BoardCard, archived: boolean) {
    persistOfflineMutation({
      kind: "archiveTask",
      taskId: card.id,
      archived,
      expectedRevision: card.revision,
    });
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => ({
        ...list,
        tasks: list.tasks.map((item) => item.id === card.id
          ? { ...item, archivedAt: archived ? new Date().toISOString() : null, revision: item.revision + 1 }
          : item),
      })),
    } : current);
  }

  function queueLocalCardDelete(card: BoardCard) {
    persistOfflineMutation({
      kind: "deleteTask",
      taskId: card.id,
      expectedRevision: card.revision,
    });
    setBoard((current) => current ? {
      ...current,
      lists: current.lists.map((list) => ({
        ...list,
        tasks: list.tasks.filter((item) => item.id !== card.id).map((item, position) => ({ ...item, position })),
      })),
    } : current);
  }

  function reorderLocalList(listId: string, position: number) {
    persistOfflineMutation({
      kind: "updateList",
      projectId: projectId ?? "",
      listId,
      data: { position },
    });
    setBoard((current) => {
      if (!current) return current;
      const lists = [...current.lists];
      const from = lists.findIndex((list) => list.id === listId);
      if (from < 0) return current;
      const [list] = lists.splice(from, 1);
      if (!list) return current;
      lists.splice(Math.min(position, lists.length), 0, list);
      return {
        ...current,
        lists: lists.map((item, index) => ({ ...item, position: index })),
      };
    });
  }

  async function saveCard(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!projectId || !cardTitle.trim() || creatingLabel) return;
    setSaving(true);
    const dueDate = cardDueDate ? new Date(`${cardDueDate}T12:00:00`).toISOString() : null;
    const updateData = {
      title: cardTitle.trim(),
      description: cardDescription.trim(),
      priority: cardPriority,
      assigneeId: cardAssigneeId || null,
      dueDate,
      expectedRevision: cardDraft?.revision ?? 0,
    };
    const createData = {
      title: cardTitle.trim(),
      description: cardDescription.trim(),
      priority: cardPriority,
      assigneeId: cardAssigneeId || null,
      dueDate,
      projectId,
      listId: newCardList ?? undefined,
    };
    const initialLabelIds = cardDraft?.labels?.map(({ label }) => label.id) ?? [];
    const labelsChanged = [...selectedLabelIds].sort().join(",") !== [...initialLabelIds].sort().join(",");
    let savedTaskId: string | null = cardDraft?.id ?? null;
    let savedRevision = cardDraft?.revision ?? 0;
    try {
      if (cardDraft) {
        if (!navigator.onLine || cardDraft.id.startsWith("offline-")) {
          queueLocalCardUpdate(cardDraft.id, updateData);
          if (labelsChanged) queueLocalTaskLabels(
            cardDraft.id,
            selectedLabelIds,
            cardDraft.id.startsWith("offline-") ? cardDraft.revision : cardDraft.revision + 1,
          );
          setCardDraft(null);
          return;
        }
        const updated = await updateTask(cardDraft.id, updateData);
        savedRevision = updated.revision;
      } else if (newCardList) {
        if (!navigator.onLine) {
          const clientId = queueLocalCardCreate(newCardList, createData);
          if (selectedLabelIds.length) queueLocalTaskLabels(clientId, selectedLabelIds, 0);
          setNewCardList(null);
          return;
        }
        const created = await createTask(createData);
        savedTaskId = created.id;
        savedRevision = created.revision;
      }
      if (savedTaskId && !savedTaskId.startsWith("offline-")) {
        if (labelsChanged) {
          await setTaskLabels(savedTaskId, selectedLabelIds, savedRevision);
          savedRevision += 1;
        }
      }
      setCardDraft(null);
      setNewCardList(null);
      await loadBoard();
      await refreshCollaboration();
    } catch (saveError) {
      console.error("Could not save card", saveError);
      if (isNetworkFailure(saveError)) {
        try {
          if (cardDraft) {
            queueLocalCardUpdate(cardDraft.id, updateData);
            if (labelsChanged) queueLocalTaskLabels(
              cardDraft.id,
              selectedLabelIds,
              cardDraft.id.startsWith("offline-") ? cardDraft.revision : cardDraft.revision + 1,
            );
            setCardDraft(null);
          } else if (newCardList) {
            const clientId = queueLocalCardCreate(newCardList, createData);
            if (selectedLabelIds.length) queueLocalTaskLabels(clientId, selectedLabelIds, 0);
            setNewCardList(null);
          }
          setError("Connection lost. Your change is saved on this device and will sync when reconnected.");
          return;
        } catch (storageError) {
          console.error("Could not save the offline card change", storageError);
          setError("Connection lost, and this change could not be saved locally. Keep this page open and retry.");
          return;
        }
      }
      await loadBoard();
      setError("The card couldn't be saved. It may have changed elsewhere; latest changes are loaded.");
    } finally {
      setSaving(false);
    }
  }

  async function addLabel() {
    if (!projectId || !canEdit || creatingLabel) return;
    const name = window.prompt("New label name");
    if (!name?.trim()) return;
    setCreatingLabel(true);
    try {
      const label = await createProjectLabel(projectId, name.trim());
      setProjectLabels((current) => [...current, label].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedLabelIds((current) => current.includes(label.id) ? current : [...current, label.id]);
      await refreshCollaboration();
    } catch (labelError) {
      console.error("Could not create board label", labelError);
      setError("Could not create the label. Check its name and try again.");
    } finally {
      setCreatingLabel(false);
    }
  }

  async function addChecklist(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cardDraft || !checklistText.trim()) return;
    try {
      if (!navigator.onLine || cardDraft.id.startsWith("offline-")) {
        const item: ChecklistItem = {
          id: `offline-checklist-${crypto.randomUUID()}`,
          taskId: cardDraft.id,
          text: checklistText.trim(),
          completed: false,
          position: checklist.length,
        };
        persistOfflineMutation({
          kind: "createChecklist",
          clientId: item.id,
          taskId: cardDraft.id,
          text: item.text,
          expectedRevision: cardDraft.revision,
        });
        setChecklist((current) => [...current, item]);
        patchLocalCard(cardDraft.id, (card) => ({
          ...card,
          checklistItems: [...(card.checklistItems ?? []), item],
          revision: card.revision + 1,
        }));
        bumpCardDraftRevision(cardDraft.id);
        setChecklistText("");
        return;
      }
      const item = await createChecklistItem(cardDraft.id, checklistText.trim(), cardDraft.revision);
      setChecklist((current) => [...current, item]);
      patchLocalCard(cardDraft.id, (card) => ({ ...card, checklistItems: [...(card.checklistItems ?? []), item] }));
      bumpCardDraftRevision(cardDraft.id);
      setChecklistText("");
      setCardActivity(await getTaskActivity(cardDraft.id));
      await refreshCollaboration();
    } catch (checklistError) {
      console.error("Could not add checklist item", checklistError);
      if (isNetworkFailure(checklistError) && cardDraft) {
        const item: ChecklistItem = {
          id: `offline-checklist-${crypto.randomUUID()}`,
          taskId: cardDraft.id,
          text: checklistText.trim(),
          completed: false,
          position: checklist.length,
        };
        persistOfflineMutation({
          kind: "createChecklist",
          clientId: item.id,
          taskId: cardDraft.id,
          text: item.text,
          expectedRevision: cardDraft.revision,
        });
        setChecklist((current) => [...current, item]);
        patchLocalCard(cardDraft.id, (card) => ({
          ...card,
          checklistItems: [...(card.checklistItems ?? []), item],
          revision: card.revision + 1,
        }));
        bumpCardDraftRevision(cardDraft.id);
        setChecklistText("");
        setError("Connection lost. The checklist item is saved locally and will sync when reconnected.");
        return;
      }
      setError("Could not add the checklist item.");
    }
  }

  async function toggleChecklist(item: ChecklistItem) {
    if (!cardDraft) return;
    if (!navigator.onLine) {
      const data = { completed: !item.completed };
      persistOfflineMutation({
        kind: "updateChecklist",
        taskId: cardDraft.id,
        itemId: item.id,
        data,
        expectedRevision: cardDraft.revision,
      });
      setChecklist((current) => current.map((entry) => entry.id === item.id ? { ...entry, ...data } : entry));
      patchLocalCard(cardDraft.id, (card) => ({
        ...card,
        checklistItems: (card.checklistItems ?? []).map((entry) => entry.id === item.id ? { ...entry, ...data } : entry),
        revision: card.revision + 1,
      }));
      bumpCardDraftRevision(cardDraft.id);
      return;
    }
    try {
      const updated = await updateChecklistItem(cardDraft.id, item.id, { completed: !item.completed }, cardDraft.revision);
      setChecklist((current) => current.map((entry) => entry.id === item.id ? updated : entry));
      patchLocalCard(cardDraft.id, (card) => ({
        ...card,
        checklistItems: (card.checklistItems ?? []).map((entry) => entry.id === item.id ? updated : entry),
      }));
      bumpCardDraftRevision(cardDraft.id);
      setCardActivity(await getTaskActivity(cardDraft.id));
      await refreshCollaboration();
    } catch (checklistError) {
      console.error("Could not update checklist item", checklistError);
      setError("Could not update the checklist item.");
    }
  }

  async function removeChecklist(item: ChecklistItem) {
    if (!cardDraft) return;
    try {
      if (!navigator.onLine) {
        persistOfflineMutation({
          kind: "deleteChecklist",
          taskId: cardDraft.id,
          itemId: item.id,
          expectedRevision: cardDraft.revision,
        });
        setChecklist((current) => current.filter((entry) => entry.id !== item.id));
        patchLocalCard(cardDraft.id, (card) => ({
          ...card,
          checklistItems: (card.checklistItems ?? []).filter((entry) => entry.id !== item.id).map((entry, position) => ({ ...entry, position })),
          revision: card.revision + 1,
        }));
        bumpCardDraftRevision(cardDraft.id);
        return;
      }
      await deleteChecklistItem(cardDraft.id, item.id, cardDraft.revision);
      setChecklist((current) => current.filter((entry) => entry.id !== item.id));
      patchLocalCard(cardDraft.id, (card) => ({
        ...card,
        checklistItems: (card.checklistItems ?? []).filter((entry) => entry.id !== item.id).map((entry, position) => ({ ...entry, position })),
      }));
      bumpCardDraftRevision(cardDraft.id);
      setCardActivity(await getTaskActivity(cardDraft.id));
      await refreshCollaboration();
    } catch (checklistError) {
      console.error("Could not delete checklist item", checklistError);
      setError("Could not remove the checklist item.");
    }
  }

  async function addComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cardDraft || !commentText.trim()) return;
    try {
      if (!navigator.onLine || cardDraft.id.startsWith("offline-")) {
        const comment: TaskComment = {
          id: `offline-comment-${crypto.randomUUID()}`,
          taskId: cardDraft.id,
          content: commentText.trim(),
          createdAt: new Date().toISOString(),
          user: { id: user?.id ?? "local", name: user?.name ?? "You" },
        };
        persistOfflineMutation({
          kind: "createComment",
          taskId: cardDraft.id,
          content: comment.content,
          expectedRevision: cardDraft.revision,
        });
        setComments((current) => [...current, comment]);
        patchLocalCard(cardDraft.id, (card) => ({
          ...card,
          comments: [...(card.comments ?? []), comment],
          revision: card.revision + 1,
        }));
        bumpCardDraftRevision(cardDraft.id);
        setCommentText("");
        return;
      }
      const comment = await createTaskComment(cardDraft.id, commentText.trim(), cardDraft.revision);
      setComments((current) => [...current, comment]);
      patchLocalCard(cardDraft.id, (card) => ({ ...card, comments: [...(card.comments ?? []), comment] }));
      bumpCardDraftRevision(cardDraft.id);
      setCommentText("");
      setCardActivity(await getTaskActivity(cardDraft.id));
      await refreshCollaboration();
    } catch (commentError) {
      console.error("Could not add comment", commentError);
      if (isNetworkFailure(commentError) && cardDraft) {
        const comment: TaskComment = {
          id: `offline-comment-${crypto.randomUUID()}`,
          taskId: cardDraft.id,
          content: commentText.trim(),
          createdAt: new Date().toISOString(),
          user: { id: user?.id ?? "local", name: user?.name ?? "You" },
        };
        persistOfflineMutation({
          kind: "createComment",
          taskId: cardDraft.id,
          content: comment.content,
          expectedRevision: cardDraft.revision,
        });
        setComments((current) => [...current, comment]);
        patchLocalCard(cardDraft.id, (card) => ({
          ...card,
          comments: [...(card.comments ?? []), comment],
          revision: card.revision + 1,
        }));
        bumpCardDraftRevision(cardDraft.id);
        setCommentText("");
        setError("Connection lost. Your comment is saved locally and will sync when reconnected.");
        return;
      }
      setError("Could not add your comment.");
    }
  }

  async function openNotification(notification: BoardNotification) {
    try {
      if (!notification.readAt) {
        await markNotificationRead(notification.id);
        setNotifications((current) => current.map((item) =>
          item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item,
        ));
      }
      setNotificationsOpen(false);
      if (notification.projectId !== projectId) {
        navigate(`/projects/${notification.projectId}`);
      } else if (notification.task) {
        const latestBoard = await getProjectBoard(notification.projectId);
        setBoard(latestBoard);
        const card = latestBoard.lists.flatMap((list) => list.tasks).find((item) => item.id === notification.task?.id);
        if (card) openCard(card);
      }
    } catch (notificationError) {
      console.error("Could not open notification", notificationError);
      setError("Could not open this notification.");
    }
  }

  async function undoLatestAction() {
    if (!projectId) return;
    try {
      await undoLastBoardAction(projectId);
      await Promise.all([loadBoard(), refreshCollaboration()]);
      setError("");
    } catch (undoError) {
      console.error("Could not undo board action", undoError);
      setError(isAxiosError(undoError) ? undoError.response?.data?.message ?? "This action can no longer be undone." : "This action can no longer be undone.");
    }
  }

  async function handleDrop(
    event: React.DragEvent<HTMLElement>,
    listId: string,
    position: number,
  ) {
    event.preventDefault();
    const dragged = dragItem.current;
    dragItem.current = null;
    const destination = board?.lists.find((list) => list.id === listId);
    if (!projectId || !board || !dragged || !canDrag || destination?.archivedAt) return;

    try {
      if (dragged.type === "list") {
        const from = board.lists.findIndex((list) => list.id === dragged.id);
        const to = board.lists.findIndex((list) => list.id === listId);
        if (from < 0 || to < 0 || from === to) return;
        const item = board.lists[from];
        if (!item) return;
        if (!navigator.onLine) {
          reorderLocalList(item.id, to);
          return;
        }
        await updateBoardList(projectId, item.id, { position: to });
      } else {
        const card = board.lists.flatMap((list) => list.tasks).find((item) => item.id === dragged.id);
        if (!card || (card.listId === listId && card.position === position)) return;
        if (!navigator.onLine) {
          queueLocalCardMove(card.id, listId, position);
          return;
        }
        await moveTask(card.id, listId, position, card.revision);
      }
      await loadBoard();
    } catch (dropError) {
      console.error("Could not move board item", dropError);
      if (isNetworkFailure(dropError)) {
        try {
          if (dragged.type === "list") {
            const from = board.lists.findIndex((list) => list.id === dragged.id);
            const to = board.lists.findIndex((list) => list.id === listId);
            if (from >= 0 && to >= 0) reorderLocalList(dragged.id, to);
          } else {
            queueLocalCardMove(dragged.id, listId, position);
          }
          setError("Connection lost. The move is saved locally and will sync when reconnected.");
          return;
        } catch (storageError) {
          console.error("Could not save the offline move", storageError);
        }
      }
      await loadBoard();
      setError("Another change happened at the same time. The latest board state has been restored.");
    }
  }

  async function handleCreateList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectId || !newListName.trim()) return;
    setSaving(true);
    try {
      if (!navigator.onLine) {
        const clientId = `offline-list-${crypto.randomUUID()}`;
        const position = board?.lists.length ?? 0;
        persistOfflineMutation({ kind: "createList", clientId, projectId, name: newListName.trim(), position });
        setBoard((current) => current ? {
          ...current,
          lists: [...current.lists, {
            id: clientId,
            name: newListName.trim(),
            projectId,
            position,
            tasks: [],
          }],
        } : current);
        setNewListName("");
        setNewListOpen(false);
        return;
      }
      await createBoardList(projectId, newListName);
      setNewListName("");
      setNewListOpen(false);
      await loadBoard();
    } catch (createError) {
      console.error("Could not create list", createError);
      if (isNetworkFailure(createError)) {
        try {
          const clientId = `offline-list-${crypto.randomUUID()}`;
          const position = board?.lists.length ?? 0;
          persistOfflineMutation({ kind: "createList", clientId, projectId, name: newListName.trim(), position });
          setBoard((current) => current ? {
            ...current,
            lists: [...current.lists, { id: clientId, name: newListName.trim(), projectId, position, tasks: [] }],
          } : current);
          setNewListName("");
          setNewListOpen(false);
          setError("Connection lost. The new list is saved locally and will sync when reconnected.");
          return;
        } catch (storageError) {
          console.error("Could not save the new list offline", storageError);
          setError("The list could not be saved locally. Keep this page open and retry.");
        }
      }
      setError("Could not create the list. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function renameList(list: BoardList) {
    if (!projectId) return;
    const name = window.prompt("Rename list", list.name);
    if (!name?.trim()) return;
    try {
      if (!navigator.onLine || list.id.startsWith("offline-list-")) {
        persistOfflineMutation({
          kind: "updateList",
          projectId,
          listId: list.id,
          data: { name: name.trim() },
        });
        setBoard((current) => current ? {
          ...current,
          lists: current.lists.map((item) => item.id === list.id ? { ...item, name: name.trim() } : item),
        } : current);
        return;
      }
      await updateBoardList(projectId, list.id, { name: name.trim() });
      await loadBoard();
    } catch (renameError) {
      console.error("Could not rename list", renameError);
      if (isNetworkFailure(renameError)) {
        persistOfflineMutation({ kind: "updateList", projectId, listId: list.id, data: { name: name.trim() } });
        setBoard((current) => current ? {
          ...current,
          lists: current.lists.map((item) => item.id === list.id ? { ...item, name: name.trim() } : item),
        } : current);
        setError("Connection lost. The list rename is saved locally and will sync when reconnected.");
        return;
      }
      setError("Could not rename the list.");
    }
  }

  async function removeList(list: BoardList) {
    if (!projectId || !window.confirm(`Delete "${list.name}"? The list must be empty.`)) return;
    if (list.tasks.length > 0) {
      setError("Move or archive the cards before deleting this list.");
      return;
    }
    if (!navigator.onLine || list.id.startsWith("offline-list-")) {
      persistOfflineMutation({ kind: "deleteList", projectId, listId: list.id });
      setBoard((current) => current ? { ...current, lists: current.lists.filter((item) => item.id !== list.id) } : current);
      return;
    }
    try {
      await deleteBoardList(projectId, list.id);
      await loadBoard();
    } catch (deleteError) {
      console.error("Could not delete list", deleteError);
      if (isNetworkFailure(deleteError)) {
        persistOfflineMutation({ kind: "deleteList", projectId, listId: list.id });
        setBoard((current) => current ? { ...current, lists: current.lists.filter((item) => item.id !== list.id) } : current);
        setError("Connection lost. The list deletion is saved locally and will sync when reconnected.");
        return;
      }
      setError("Only empty lists can be deleted. Move its cards first.");
    }
  }

  async function toggleListArchive(list: BoardList) {
    if (!projectId) return;
    if (!navigator.onLine) {
      const archived = !list.archivedAt;
      persistOfflineMutation({ kind: "updateList", projectId, listId: list.id, data: { archived } });
      setBoard((current) => current ? {
        ...current,
        lists: current.lists.map((item) => item.id === list.id
          ? { ...item, archivedAt: archived ? new Date().toISOString() : null }
          : item),
      } : current);
      return;
    }
    try {
      await updateBoardList(projectId, list.id, { archived: !list.archivedAt });
      await loadBoard();
    } catch (archiveError) {
      console.error("Could not archive list", archiveError);
      if (isNetworkFailure(archiveError)) {
        const archived = !list.archivedAt;
        persistOfflineMutation({ kind: "updateList", projectId, listId: list.id, data: { archived } });
        setBoard((current) => current ? {
          ...current,
          lists: current.lists.map((item) => item.id === list.id
            ? { ...item, archivedAt: archived ? new Date().toISOString() : null }
            : item),
        } : current);
        setError("Connection lost. The list archive change is saved locally and will sync when reconnected.");
        return;
      }
      setError("Could not update this list.");
    }
  }

  async function toggleCardArchive(card: BoardCard) {
    if (!navigator.onLine) {
      queueLocalCardArchive(card, !card.archivedAt);
      return;
    }
    try {
      await archiveTask(card.id, !card.archivedAt, card.revision);
      await loadBoard();
    } catch (archiveError) {
      console.error("Could not archive card", archiveError);
      if (isNetworkFailure(archiveError)) {
        queueLocalCardArchive(card, !card.archivedAt);
        setError("Connection lost. The card archive change is saved locally and will sync when reconnected.");
        return;
      }
      setError("Could not update this card.");
    }
  }

  async function removeCard(card: BoardCard) {
      if (!window.confirm(`Delete “${card.title}” permanently?`)) return;
      try {
        if (!navigator.onLine) {
          queueLocalCardDelete(card);
        } else {
          await deleteTask(card.id, card.revision);
          await loadBoard();
        }
        setCardDraft(null);
        setNewCardList(null);
      } catch (deleteError) {
        console.error("Could not delete card", deleteError);
        if (isNetworkFailure(deleteError)) {
          queueLocalCardDelete(card);
          setCardDraft(null);
          setError("Connection lost. The card deletion is saved on this device and will sync when reconnected.");
          return;
        }
        await loadBoard();
        setError("The card changed before it could be deleted. Latest board state loaded.");
    }
  }

  const connectionLabel: Record<ConnectionState, string> = {
    connecting: "Connecting",
    online: "Live",
    reconnecting: "Reconnecting",
    offline: "Offline",
    syncing: "Syncing",
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center gap-3 text-slate-500">
        <Loader2 className="animate-spin" size={20} />
        Loading your board…
      </div>
    );
  }

  if (!board) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <button onClick={() => navigate("/projects")} aria-label="Back to projects" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-600">
          <ArrowLeft size={16} />Back to projects
        </button>
        <h1 className="text-xl font-semibold text-slate-900">Board unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">{error || "You may not have access to this board."}</p>
        <button onClick={() => void loadBoard()} className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-[#f7f8fc]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex min-h-[76px] flex-wrap items-center justify-between gap-4 px-5 py-3 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => navigate("/projects")} aria-label="Back to projects" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
              <ArrowLeft size={19} />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Board</p>
              <h1 className="truncate text-xl font-bold text-slate-900">{board.name}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${connection === "online" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              {connection === "online" ? <Signal size={14} /> : connection === "syncing" ? <Loader2 className="animate-spin" size={14} /> : <SignalZero size={14} />}
              {connectionLabel[connection]}
            </div>
            {offlineQueue.length > 0 && <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">{offlineQueue.length} pending</span>}
            <div className="flex -space-x-2" aria-label={`${uniqueViewers.length} people viewing`}>
              {uniqueViewers.slice(0, 4).map((viewer) => (
                <span key={viewer.id} title={viewer.name} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-indigo-100 text-xs font-bold text-indigo-700">
                  {viewer.name.slice(0, 1).toUpperCase()}
                </span>
              ))}
              {uniqueViewers.length > 4 && <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-bold text-slate-600">+{uniqueViewers.length - 4}</span>}
              <span className="ml-3 flex items-center gap-1.5 text-xs text-slate-500"><UsersRound size={14} />{uniqueViewers.length} viewing</span>
            </div>
            <button onClick={() => setActivityOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><Activity size={15} />Activity</button>
            <div className="relative">
              <button onClick={() => setNotificationsOpen((open) => !open)} aria-label="Notifications" className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Bell size={17} />{notifications.some((item) => !item.readAt) && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />}</button>
              {notificationsOpen && <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold text-slate-800">Notifications</h2><button onClick={() => { void markAllNotificationsRead().then(() => setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })))).catch((readError) => { console.error("Could not mark notifications read", readError); setError("Could not update notifications."); }); }} className="text-xs font-semibold text-indigo-600">Mark all read</button></div>
                <div className="max-h-80 space-y-1 overflow-y-auto">{notifications.length === 0 && <p className="py-4 text-center text-xs text-slate-500">You're all caught up.</p>}{notifications.map((item) => <button key={item.id} onClick={() => void openNotification(item)} className={`block w-full rounded-lg p-2 text-left text-xs ${item.readAt ? "text-slate-500 hover:bg-slate-50" : "bg-indigo-50 text-slate-800 hover:bg-indigo-100"}`}><span className="font-semibold">{item.project.name}</span><span className="block mt-0.5">{item.content}</span><time className="mt-1 block text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</time></button>)}</div>
              </div>}
            </div>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search cards" className="w-44 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400" />
            </div>
            <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter by due date" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              <option value="all">All due dates</option>
              <option value="overdue">Overdue</option>
              <option value="week">Due this week</option>
              <option value="none">No due date</option>
            </select>
            <select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} aria-label="Filter by assignee" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              <option value="all">All assignees</option>
              {[...new Map(board.lists.flatMap((list) => list.tasks).filter((card) => card.assignee).map((card) => [card.assignee!.id, card.assignee!.name])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <select value={labelFilter} onChange={(event) => setLabelFilter(event.target.value)} aria-label="Filter by label" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              <option value="all">All labels</option>
              {projectLabels.map((label) => <option key={label.id} value={label.id}>{label.name}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} className="rounded border-slate-300 text-indigo-600" />
              Archived
            </label>
          </div>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-x-auto px-5 py-6 lg:px-8">
        {error && (
          <div role="status" className="mb-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{error}</span>
            <div className="flex shrink-0 items-center gap-3">
              {conflictPending && offlineQueue[0] && ["update", "move", "archiveTask", "deleteTask"].includes(offlineQueue[0].kind) && <button onClick={keepOfflineChanges} className="font-semibold underline">Keep mine</button>}
              {conflictPending && <button onClick={discardOfflineChanges} className="font-semibold underline">Discard pending</button>}
              {!conflictPending && offlineQueue.length > 0 && <button onClick={() => void flushOfflineQueue()} className="font-semibold underline">Retry sync</button>}
              <button onClick={() => void loadBoard()} className="font-semibold underline">Refresh</button>
            </div>
          </div>
        )}
        {connection === "offline" && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            You're offline. Card and list changes are saved on this device and will sync when reconnected.
          </div>
        )}
        <div className="flex min-h-[calc(100vh-180px)] items-start gap-4">
          {board.lists.filter((list) => showArchived || !list.archivedAt).map((list, listIndex) => {
              const canReorder = canDrag && !list.archivedAt;
              const cards = list.tasks.filter((card) => {
                if (!showArchived && card.archivedAt) return false;
                const matchesSearch = `${card.title} ${card.description ?? ""}`.toLowerCase().includes(search.toLowerCase());
                const matchesLabel = labelFilter === "all" || card.labels?.some(({ label }) => label.id === labelFilter);
                const due = card.dueDate ? new Date(card.dueDate) : null;
                due?.setHours(0, 0, 0, 0);
                const matchesDue =
                  filter === "all" ||
                  (filter === "none" && !due) ||
                  (filter === "overdue" && due !== null && due < today) ||
                  (filter === "week" && due !== null && due >= today && due <= endOfWeek);
                const matchesAssignee = assigneeFilter === "all" || card.assigneeId === assigneeFilter;
                return matchesSearch && matchesDue && matchesLabel && matchesAssignee;
              });
              return (
                <section
                  key={list.id}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => void handleDrop(event, list.id, list.tasks.length)}
                  className={`flex w-[300px] min-w-[300px] flex-col rounded-2xl border p-3 ${list.archivedAt ? "border-amber-200 bg-amber-50/80" : "border-slate-200 bg-slate-100/80"}`}
                >
                  <div
                    draggable={canReorder}
                    onDragStart={(event) => {
                      dragItem.current = { type: "list", id: list.id };
                      event.dataTransfer.setData("application/x-syncboard-list", list.id);
                    }}
                    onDrop={(event) => {
                      if (dragItem.current?.type === "list") {
                        void handleDrop(event, list.id, listIndex);
                      }
                    }}
                    className="mb-3 flex items-center justify-between gap-2 px-1"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Circle size={10} className="shrink-0 fill-indigo-400 text-indigo-400" />
                      <h2 className="truncate text-sm font-bold text-slate-800">{list.name}</h2>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500">{cards.length}</span>
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 items-center">
                        {!list.archivedAt && <button onClick={() => void renameList(list)} aria-label={`Rename ${list.name}`} title="Rename list" className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"><MoreHorizontal size={17} /></button>}
                        <button onClick={() => void toggleListArchive(list)} aria-label={list.archivedAt ? `Restore ${list.name}` : `Archive ${list.name}`} title={list.archivedAt ? "Restore list" : "Archive list"} className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-amber-600"><Archive size={15} /></button>
                        <button onClick={() => void removeList(list)} aria-label={`Delete ${list.name}`} title="Delete empty list" className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-red-600"><Trash2 size={15} /></button>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    {cards.map((card, cardIndex) => (
                      <article
                        key={card.id}
                        draggable={canReorder && !card.archivedAt}
                        onDragStart={(event) => {
                          event.stopPropagation();
                          dragItem.current = { type: "card", id: card.id };
                          event.dataTransfer.setData("application/x-syncboard-card", card.id);
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.stopPropagation();
                          void handleDrop(event, list.id, cardIndex);
                        }}
                        onClick={() => openCard(card)}
                        className={`cursor-pointer rounded-xl border p-3.5 shadow-sm transition hover:border-indigo-200 hover:shadow-md ${card.archivedAt ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white"}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div><h3 className="text-sm font-semibold leading-5 text-slate-800">{card.title}</h3>{card.archivedAt && <span className="mt-1 inline-block text-[10px] font-bold uppercase tracking-wide text-amber-700">Archived</span>}</div>
                          <div className="flex items-center gap-1">
                            <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${card.priority === "HIGH" ? "bg-rose-50 text-rose-700" : card.priority === "LOW" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}>{card.priority}</span>
                            {canEdit && <button onClick={(event) => { event.stopPropagation(); void toggleCardArchive(card); }} title={card.archivedAt ? "Restore card" : "Archive card"} aria-label={card.archivedAt ? "Restore card" : "Archive card"} className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-amber-600"><Archive size={14} /></button>}
                          </div>
                        </div>
                        {card.labels && card.labels.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{card.labels.map(({ label }) => <span key={label.id} className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: `${label.color}20`, color: label.color }}>{label.name}</span>)}</div>}
                        {card.description && <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-xs leading-5 text-slate-500">{renderBasicFormatting(card.description)}</p>}
                        {card.dueDate && (
                          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays size={13} />{new Date(card.dueDate).toLocaleDateString()}</p>
                        )}
                        {card.assignee && (
                          <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">{card.assignee.name.slice(0, 1).toUpperCase()}</span>
                            <span className="truncate text-xs text-slate-500">{card.assignee.name}</span>
                          </div>
                        )}
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                          {!!card.checklistItems?.length && <span className="inline-flex items-center gap-1"><CheckSquare size={12} />{card.checklistItems.filter((item) => item.completed).length}/{card.checklistItems.length}</span>}
                          {viewers.filter((viewer) => viewer.editing && viewer.cardId === card.id && (viewer.userId ?? viewer.id) !== user?.id).map((viewer) => viewer.name).filter((name, index, list) => list.indexOf(name) === index).map((name) => <span key={name} className="text-indigo-600">{name} editing</span>)}
                        </div>
                      </article>
                    ))}
                    {cards.length === 0 && <p className="px-2 py-5 text-center text-xs text-slate-400">{search || filter !== "all" || assigneeFilter !== "all" || labelFilter !== "all" ? "No matching cards" : "Drop a card here"}</p>}
                  </div>
                  {canEdit && !list.archivedAt && (
                    <button onClick={() => openNewCard(list.id)} className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-slate-500 transition hover:bg-white hover:text-indigo-600">
                      <Plus size={16} /> Add a card
                    </button>
                  )}
                </section>
              );
          })}
          {canEdit && (
            <button onClick={() => setNewListOpen(true)} className="flex h-12 w-[300px] min-w-[300px] items-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 text-sm font-semibold text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700">
              <Plus size={17} /> Add another list
            </button>
          )}
        </div>
      </main>

      {activityOpen && <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/30" onMouseDown={(event) => { if (event.target === event.currentTarget) setActivityOpen(false); }}>
        <aside className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
          <div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Board history</p><h2 className="text-xl font-bold text-slate-900">Recent activity</h2></div><button onClick={() => setActivityOpen(false)} aria-label="Close activity" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
          {latestOwnAction?.undoable && !latestOwnAction.undoneAt && latestOwnAction.targetId && <button onClick={() => void undoLatestAction()} className="mb-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white"><Undo2 size={15} />Undo my last action</button>}
          <div className="space-y-4">{boardActivity.map((item) => <div key={item.id} className="border-l-2 border-indigo-100 pl-3"><p className="text-sm text-slate-700"><span className="font-semibold">{item.actor.name}</span> {item.description}</p><time className="text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</time>{item.undoneAt && <span className="ml-2 text-xs text-slate-400">(undone)</span>}</div>)}</div>
        </aside>
      </div>}

      {(cardDraft || newCardList) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) { setCardDraft(null); setNewCardList(null); } }}>
          <div className="max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{cardDraft ? "Card details" : "New card"}</p><h2 className="mt-1 text-xl font-bold text-slate-900">{cardDraft ? "Edit card" : "Create card"}</h2></div>
              <button type="button" onClick={() => { setCardDraft(null); setNewCardList(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={19} /></button>
            </div>
            <label className="block text-sm font-medium text-slate-700">Title<input autoFocus={canEdit} readOnly={!canEdit} required maxLength={150} value={cardTitle} onChange={(event) => setCardTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-400 read-only:bg-slate-50" /></label>
            <label className="block text-sm font-medium text-slate-700">Description<textarea rows={4} readOnly={!canEdit} maxLength={5000} value={cardDescription} onChange={(event) => setCardDescription(event.target.value)} className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-400 read-only:bg-slate-50" placeholder="Supports **bold**, *italic*, `code`, and [links](https://example.com)." /></label>
            {cardDescription && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{renderBasicFormatting(cardDescription)}</p>}
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm font-medium text-slate-700">Priority<select disabled={!canEdit} value={cardPriority} onChange={(event) => setCardPriority(event.target.value as TaskPriority)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 disabled:bg-slate-50"><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></label>
              <label className="block text-sm font-medium text-slate-700">Due date<input disabled={!canEdit} type="date" value={cardDueDate} onChange={(event) => setCardDueDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 disabled:bg-slate-50" /></label>
            </div>
            <label className="block text-sm font-medium text-slate-700">Assignee<select disabled={!canEdit} value={cardAssigneeId} onChange={(event) => setCardAssigneeId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 disabled:bg-slate-50"><option value="">Unassigned</option>{workspaceMembers.map((member) => <option key={member.userId} value={member.userId}>{member.user.name}</option>)}</select></label>
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800"><Tag className="mr-1 inline" size={15} />Labels</h3>{canEdit && <button type="button" onClick={() => void addLabel()} className="text-xs font-semibold text-indigo-600">New label</button>}</div>
              {projectLabels.length === 0 && <p className="text-xs text-slate-500">No labels created for this board.</p>}
              <div className="flex flex-wrap gap-2">{projectLabels.map((label) => <label key={label.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs" style={{ borderColor: label.color, color: label.color }}><input type="checkbox" disabled={!canEdit} checked={selectedLabelIds.includes(label.id)} onChange={(event) => setSelectedLabelIds((current) => event.target.checked ? [...current, label.id] : current.filter((id) => id !== label.id))} />{label.name}</label>)}</div>
            </section>
            {cardDraft && (
              <>
                <section className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold text-slate-800"><CheckSquare className="mr-1 inline" size={15} />Checklist</h3>
                  {checklist.map((item) => <div key={item.id} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!canEdit} checked={item.completed} onChange={() => void toggleChecklist(item)} /><span className={`flex-1 ${item.completed ? "text-slate-400 line-through" : "text-slate-700"}`}>{item.text}</span>{canEdit && <button type="button" onClick={() => void removeChecklist(item)} aria-label="Remove checklist item" className="text-slate-400 hover:text-red-600"><X size={14} /></button>}</div>)}
                  {canEdit && <form onSubmit={addChecklist} className="flex gap-2"><input maxLength={240} value={checklistText} onChange={(event) => setChecklistText(event.target.value)} placeholder="Add checklist item" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button className="rounded-lg bg-slate-100 px-3 text-sm font-semibold text-slate-700">Add</button></form>}
                </section>
                <section className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold text-slate-800"><MessageCircle className="mr-1 inline" size={15} />Comments</h3>
                  {comments.map((comment) => <div key={comment.id} className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-700">{comment.user.name} <span className="font-normal text-slate-400">{new Date(comment.createdAt).toLocaleString()}</span></p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{comment.content}</p></div>)}
                  {comments.length === 0 && <p className="text-xs text-slate-500">No comments yet.</p>}
                  {canEdit && <form onSubmit={addComment} className="flex gap-2"><input maxLength={5000} value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Write a comment; use @name to mention a teammate" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button disabled={!commentText.trim()} aria-label="Send comment" className="rounded-lg bg-indigo-600 px-3 text-white disabled:opacity-50"><Send size={15} /></button></form>}
                </section>
                <section className="space-y-2 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold text-slate-800"><Activity className="mr-1 inline" size={15} />Card history</h3>
                  {cardActivity.map((item) => <p key={item.id} className="text-xs text-slate-600"><span className="font-semibold">{item.actor.name}</span> {item.description} <time className="text-slate-400">{new Date(item.createdAt).toLocaleString()}</time></p>)}
                  {cardActivity.length === 0 && <p className="text-xs text-slate-500">No history yet.</p>}
                </section>
              </>
            )}
            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              {cardDraft && canEdit && <button type="button" disabled={saving} onClick={() => void removeCard(cardDraft)} className="mr-auto rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">Delete card</button>}
              <button type="button" disabled={saving} onClick={() => { setCardDraft(null); setNewCardList(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
              {canEdit && <button type="button" onClick={() => void saveCard()} disabled={saving || creatingLabel || !cardTitle.trim()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving && <Loader2 size={15} className="animate-spin" />}{creatingLabel ? "Creating label..." : cardDraft ? "Save changes" : "Create card"}</button>}
            </div>
          </div>
        </div>
      )}
      {newListOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <form onSubmit={handleCreateList} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-slate-900">Add a list</h2><button type="button" onClick={() => setNewListOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
            <label className="block text-sm font-medium text-slate-700">List name<input autoFocus required maxLength={80} value={newListName} onChange={(event) => setNewListName(event.target.value)} placeholder="e.g. In review" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 outline-none focus:border-indigo-400" /></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setNewListOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button disabled={saving || !newListName.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Add list</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

export default BoardPage;
