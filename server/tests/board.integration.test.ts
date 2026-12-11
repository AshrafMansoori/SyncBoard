import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import argon2 from "argon2";
import prisma from "../src/config/prisma.js";
import { createProject, getWorkspaceProjects } from "../src/services/project.service.js";
import {
  createBoardList,
  deleteBoardList,
  getProjectBoard,
  updateBoardList,
} from "../src/services/board.service.js";
import { createTask, getAssignedTasks, getTaskById, moveTask, updateTask } from "../src/services/task.service.js";
import {
  addChecklistItem,
  createDueSoonNotifications,
  createProjectLabel,
  createTaskComment,
  getBoardActivity,
  getBoardPresence,
  listNotifications,
  setTaskLabels,
  undoLastBoardAction,
  updateBoardPresence,
  updateChecklistItem,
} from "../src/services/collaboration.service.js";
import {
  acceptWorkspaceInvitation,
  createWorkspace,
  createWorkspaceInvitation,
  deleteWorkspace,
  updateWorkspace,
} from "../src/services/workspace.service.js";
import { enqueueOfflineMutation, syncOfflineQueue } from "../../client/src/services/offlineQueue.js";
import AppError from "../src/utils/AppError.js";

test(
  "workspace roles, concurrent card writes and moves, and reconnect sync",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const suffix = randomUUID();
    const password = await argon2.hash(randomUUID());
    const emails = ["owner", "admin", "member", "viewer", "invitee"].map(
      (role) => `syncboard-${role}-${suffix}@example.invalid`,
    );
    const users = await Promise.all(emails.map((email, index) => prisma.user.create({
      data: { email, name: `Test ${index}`, password },
      select: { id: true },
    })));
    const [owner, admin, member, viewer, invitee] = users;
    if (!owner || !admin || !member || !viewer || !invitee) throw new Error("Could not provision test users");
    let workspaceId: string | undefined;

    try {
      const workspace = await createWorkspace(owner.id, { name: `Integration ${suffix}` });
      workspaceId = workspace.id;
      await prisma.workspaceMember.createMany({
        data: [
          { workspaceId, userId: admin.id, role: "ADMIN" },
          { workspaceId, userId: member.id, role: "MEMBER" },
          { workspaceId, userId: viewer.id, role: "VIEWER" },
        ],
      });
      const updatedWorkspace = await updateWorkspace(admin.id, workspaceId, {
        name: `${workspace.name} updated`,
        description: "Updated workspace",
      });
      assert.equal(updatedWorkspace.name, `${workspace.name} updated`);
      assert.equal(updatedWorkspace.description, "Updated workspace");
      await assert.rejects(
        updateWorkspace(viewer.id, workspaceId, { name: "Viewer edit" }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      await assert.rejects(
        deleteWorkspace(admin.id, workspaceId),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      await assert.rejects(
        createWorkspaceInvitation(viewer.id, workspaceId, { role: "MEMBER" }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      await assert.rejects(
        createWorkspaceInvitation(admin.id, workspaceId, { role: "ADMIN" }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      const invitation = await createWorkspaceInvitation(owner.id, workspaceId, { role: "VIEWER" });
      const inviteToken = invitation.inviteUrl.split("/").pop();
      if (!inviteToken) throw new Error("Invitation URL did not include a token");
      const accepted = await acceptWorkspaceInvitation(invitee.id, inviteToken);
      assert.equal(accepted.role, "VIEWER");
      assert.deepEqual(await acceptWorkspaceInvitation(invitee.id, inviteToken), accepted);
      const project = await createProject(owner.id, { name: "Concurrency board", workspaceId });
      const todo = await prisma.boardList.findFirstOrThrow({
        where: { projectId: project.id, name: "To do" },
      });

      for (const user of [owner, admin, member]) {
        await createTask(user.id, { title: `Created by ${user.id}`, projectId: project.id });
      }
      await assert.rejects(
        createTask(viewer.id, { title: "Viewer write", projectId: project.id }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      await assert.rejects(
        createProject(viewer.id, { name: "Forbidden board", workspaceId }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      const viewerBoard = await getProjectBoard(viewer.id, project.id);
      assert.equal(viewerBoard.currentRole, "VIEWER");
      assert.ok((await getWorkspaceProjects(viewer.id, workspaceId)).some((item) => item.id === project.id));

      const contested = await createTask(owner.id, {
        title: "Concurrent edit target",
        projectId: project.id,
      });
      const simultaneousEdits = await Promise.allSettled([
        updateTask(admin.id, contested.id, { title: "Admin edit", expectedRevision: contested.revision }),
        updateTask(member.id, contested.id, { title: "Member edit", expectedRevision: contested.revision }),
      ]);
      assert.equal(simultaneousEdits.filter((result) => result.status === "fulfilled").length, 1);
      const rejectedEdit = simultaneousEdits.find((result) => result.status === "rejected");
      assert.ok(rejectedEdit?.status === "rejected");
      assert.ok(rejectedEdit.reason instanceof AppError);
      assert.equal(rejectedEdit.reason.statusCode, 409);
      await assert.rejects(
        updateTask(viewer.id, contested.id, { title: "Forbidden edit" }),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );

      const moveTargets = await Promise.all([
        createTask(owner.id, { title: "Move A", projectId: project.id }),
        createTask(owner.id, { title: "Move B", projectId: project.id }),
      ]);
      const moveWithRetry = async (userId: string, taskId: string, position: number) => {
        for (let attempt = 0; attempt < 10; attempt += 1) {
          const current = await getTaskById(userId, taskId);
          try {
            return await moveTask(userId, taskId, todo.id, position, current.revision);
          } catch (error) {
            if (!(error instanceof AppError) || error.statusCode !== 409) throw error;
          }
        }
        throw new Error("Card move could not settle after concurrent retries");
      };
      await Promise.all([
        moveWithRetry(admin.id, moveTargets[0]!.id, 1),
        moveWithRetry(member.id, moveTargets[1]!.id, 0),
      ]);

      const [adminView, memberView] = await Promise.all([
        getProjectBoard(admin.id, project.id),
        getProjectBoard(member.id, project.id),
      ]);
      assert.deepEqual(adminView.lists, memberView.lists);
      const orderedTasks = adminView.lists.find((list) => list.id === todo.id)?.tasks ?? [];
      assert.deepEqual(
        orderedTasks.map((task) => task.position),
        orderedTasks.map((_, index) => index),
      );

      const offlineCard = await createTask(member.id, {
        title: "Before offline edit",
        projectId: project.id,
      });
      const queue = enqueueOfflineMutation([], {
        kind: "update",
        taskId: offlineCard.id,
        data: { title: "Edited offline", expectedRevision: offlineCard.revision },
      });
      const disconnected = await syncOfflineQueue(queue, async () => {
        throw new Error("simulated network outage");
      });
      assert.equal(disconnected.remaining.length, 1);
      const reconnected = await syncOfflineQueue(disconnected.remaining, async (mutation) => {
        if (mutation.kind !== "update") throw new Error("Expected an offline card update");
        const updated = await updateTask(member.id, mutation.taskId, mutation.data);
        return { revision: updated.revision };
      });
      assert.equal(reconnected.remaining.length, 0);
      assert.equal((await getTaskById(member.id, offlineCard.id)).title, "Edited offline");

      const label = await createProjectLabel(owner.id, project.id, "Urgent", "#ef4444");
      const latestContested = await getTaskById(member.id, contested.id);
      const labeledTask = await setTaskLabels(member.id, contested.id, [label.id], latestContested.revision);
      assert.equal((await getTaskById(member.id, contested.id)).labels?.[0]?.label.name, "Urgent");
      const checklistItem = await addChecklistItem(member.id, contested.id, "Verify regression", labeledTask.revision);
      assert.equal((await updateChecklistItem(member.id, contested.id, checklistItem.id, { completed: true }, labeledTask.revision + 1)).completed, true);
      await assert.rejects(
        addChecklistItem(viewer.id, contested.id, "Viewer cannot edit checklist"),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      const assignedTask = await createTask(admin.id, {
        title: "Due soon task",
        projectId: project.id,
        assigneeId: viewer.id,
        dueDate: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
      assert.ok((await getAssignedTasks(viewer.id)).some((task) => task.id === assignedTask.id));
      assert.ok(!(await getAssignedTasks(member.id)).some((task) => task.id === assignedTask.id));
      await createTaskComment(member.id, assignedTask.id, "@Test 3 please review this", assignedTask.revision);
      await createDueSoonNotifications();
      const viewerNotifications = await listNotifications(viewer.id);
      assert.ok(viewerNotifications.some((notification) => notification.kind === "assignment"));
      assert.ok(viewerNotifications.some((notification) => notification.kind === "mention"));
      assert.ok(viewerNotifications.some((notification) => notification.kind === "due_soon"));
      await updateBoardPresence(member.id, project.id, suffix, assignedTask.id, true);
      assert.ok((await getBoardPresence(owner.id, project.id)).some((entry) => entry.userId === member.id && entry.cardId === assignedTask.id));
      assert.ok((await getBoardActivity(owner.id, project.id)).some((entry) => entry.action === "comment.created"));

      const undoTask = await createTask(member.id, { title: "Undo target", projectId: project.id });
      await updateTask(member.id, undoTask.id, {
        title: "Changed title",
        expectedRevision: undoTask.revision,
      });
      await undoLastBoardAction(member.id, project.id);
      assert.equal((await getTaskById(member.id, undoTask.id)).title, "Undo target");

      const createdList = await createBoardList(owner.id, project.id, "Undo create");
      await undoLastBoardAction(owner.id, project.id);
      assert.equal(await prisma.boardList.findUnique({ where: { id: createdList.id } }), null);

      const renamedList = await createBoardList(owner.id, project.id, "Undo rename");
      await updateBoardList(owner.id, project.id, renamedList.id, { name: "Renamed list" });
      await undoLastBoardAction(owner.id, project.id);
      assert.equal((await prisma.boardList.findUniqueOrThrow({ where: { id: renamedList.id } })).name, "Undo rename");

      const deletedList = await createBoardList(owner.id, project.id, "Undo delete");
      await deleteBoardList(owner.id, project.id, deletedList.id);
      await undoLastBoardAction(owner.id, project.id);
      assert.equal((await prisma.boardList.findUniqueOrThrow({ where: { id: deletedList.id } })).name, "Undo delete");

      await assert.rejects(
        moveTask(viewer.id, moveTargets[0]!.id, todo.id, 0),
        (error: unknown) => error instanceof AppError && error.statusCode === 403,
      );
      await deleteWorkspace(owner.id, workspaceId);
      workspaceId = undefined;
    } finally {
      if (workspaceId) {
        await prisma.workspace.delete({ where: { id: workspaceId } });
      }
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
    }
  },
);
