import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOfflineMutations,
  enqueueOfflineMutation,
  syncOfflineQueue,
  type OfflineMutation,
} from "../../client/src/services/offlineQueue.js";

test("offline edits remain queued while disconnected and sync after reconnect", async () => {
  const pending: OfflineMutation[] = enqueueOfflineMutation([], {
    kind: "update",
    taskId: "card-1",
    data: { title: "Edited offline", expectedRevision: 3 },
  });
  const disconnected = await syncOfflineQueue(pending, async () => {
    throw new Error("network unavailable");
  });
  assert.equal(disconnected.failed, true);
  assert.deepEqual(disconnected.remaining, pending);

  const sent: OfflineMutation[] = [];
  const reconnected = await syncOfflineQueue(disconnected.remaining, async (mutation) => {
    sent.push(mutation);
    return { revision: 4 };
  });
  assert.equal(reconnected.failed, false);
  assert.equal(reconnected.remaining.length, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.kind, "update");
});

test("multiple offline edits to a new card coalesce into its queued create", () => {
  let queue: OfflineMutation[] = [{
    kind: "create",
    clientId: "offline-card",
    data: { title: "First title", projectId: "board-1", listId: "list-1" },
  }];
  queue = enqueueOfflineMutation(queue, {
    kind: "update",
    taskId: "offline-card",
    data: { title: "Final title" },
  });
  assert.equal(queue.length, 1);
  assert.equal(queue[0]?.kind, "create");
  if (queue[0]?.kind === "create") {
    assert.equal(queue[0].data.title, "Final title");
  }
});

test("offline archive/delete mutations use the created card id and current revision", async () => {
  const queue = enqueueOfflineMutation([{
    kind: "create",
    clientId: "offline-card",
    data: { title: "Offline card", projectId: "board-1", listId: "list-1" },
  }], {
    kind: "archiveTask",
    taskId: "offline-card",
    archived: true,
    expectedRevision: 0,
  });
  const sent: OfflineMutation[] = [];
  const result = await syncOfflineQueue(queue, async (mutation) => {
    sent.push(mutation);
    if (mutation.kind === "create") return { id: "real-card", revision: 0 };
    if (mutation.kind === "archiveTask") return { revision: 1 };
    throw new Error("Unexpected offline mutation");
  });
  assert.equal(result.failed, false);
  assert.equal(sent[1]?.kind, "archiveTask");
  if (sent[1]?.kind === "archiveTask") {
    assert.equal(sent[1].taskId, "real-card");
    assert.equal(sent[1].expectedRevision, 0);
  }

  const deletedQueue = enqueueOfflineMutation(queue, {
    kind: "deleteTask",
    taskId: "offline-card",
    expectedRevision: 1,
  });
  assert.deepEqual(deletedQueue, []);
});

test("offline overlays reflect archive and deletion without mutating cached data", () => {
  const board = {
    id: "board-1",
    name: "Board",
    description: null,
    workspaceId: "workspace-1",
    revision: 1,
    currentRole: "MEMBER" as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lists: [{
      id: "list-1",
      name: "To do",
      projectId: "board-1",
      position: 0,
      tasks: [{
        id: "card-1",
        title: "Card",
        description: null,
        status: "TODO" as const,
        priority: "MEDIUM" as const,
        projectId: "board-1",
        listId: "list-1",
        position: 0,
        revision: 2,
        assigneeId: null,
        dueDate: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }],
    }],
  };
  const archived = applyOfflineMutations(board, [{
    kind: "archiveTask",
    taskId: "card-1",
    archived: true,
    expectedRevision: 2,
  }]);
  assert.ok(archived.lists[0]?.tasks[0]?.archivedAt);
  assert.equal(board.lists[0]?.tasks[0]?.archivedAt, undefined);
  const deleted = applyOfflineMutations(board, [{
    kind: "deleteTask",
    taskId: "card-1",
    expectedRevision: 2,
  }]);
  assert.equal(deleted.lists[0]?.tasks.length, 0);
});

test("offline card labels, checklist edits, and comments sync with mapped ids and revisions", async () => {
  const queue: OfflineMutation[] = [
    { kind: "create", clientId: "offline-card", data: { title: "Work offline", projectId: "board-1", listId: "list-1" } },
    {
      kind: "setLabels",
      taskId: "offline-card",
      labelIds: ["label-1"],
      labels: [{ id: "label-1", name: "Bug", color: "#ef4444" }],
      expectedRevision: 0,
    },
    {
      kind: "createChecklist",
      clientId: "offline-check",
      taskId: "offline-card",
      text: "Verify",
      expectedRevision: 1,
    },
    {
      kind: "updateChecklist",
      taskId: "offline-card",
      itemId: "offline-check",
      data: { completed: true },
      expectedRevision: 2,
    },
    {
      kind: "createComment",
      taskId: "offline-card",
      content: "Looks good",
      expectedRevision: 3,
    },
  ];
  const sent: OfflineMutation[] = [];
  const result = await syncOfflineQueue(queue, async (mutation) => {
    sent.push(mutation);
    if (mutation.kind === "create") return { id: "real-card", revision: 0 };
    if (mutation.kind === "setLabels") return { revision: 1 };
    if (mutation.kind === "createChecklist") return { id: "real-check", revision: 2 };
    if (mutation.kind === "updateChecklist") return { revision: 3 };
    if (mutation.kind === "createComment") return { revision: 4 };
    throw new Error("Unexpected offline mutation");
  });
  assert.equal(result.failed, false);
  assert.equal(sent[1]?.kind, "setLabels");
  if (sent[1]?.kind === "setLabels") {
    assert.equal(sent[1].taskId, "real-card");
    assert.equal(sent[1].expectedRevision, 0);
  }
  assert.equal(sent[3]?.kind, "updateChecklist");
  if (sent[3]?.kind === "updateChecklist") {
    assert.equal(sent[3].taskId, "real-card");
    assert.equal(sent[3].itemId, "real-check");
    assert.equal(sent[3].expectedRevision, 2);
  }
  assert.equal(sent[4]?.kind, "createComment");
  if (sent[4]?.kind === "createComment") {
    assert.equal(sent[4].taskId, "real-card");
    assert.equal(sent[4].expectedRevision, 3);
  }
});
