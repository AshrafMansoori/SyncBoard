import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import prisma from "../src/config/prisma.js";
import { createProject } from "../src/services/project.service.js";
import { getProjectBoard } from "../src/services/board.service.js";
import { createTask, moveTask } from "../src/services/task.service.js";
import { createWorkspace } from "../src/services/workspace.service.js";

const userCount = 50;
const runId = randomUUID();
const emails = Array.from(
  { length: userCount },
  (_, index) => `syncboard-load-${runId}-${index}@example.invalid`,
);
const startedAt = Date.now();
let workspaceId: string | undefined;

try {
  const password = await argon2.hash(randomUUID());
  await prisma.user.createMany({
    data: emails.map((email, index) => ({
      email,
      name: `Load user ${index + 1}`,
      password,
    })),
  });
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const usersByEmail = new Map(users.map((user) => [user.email, user]));
  const orderedUsers = emails.map((email) => usersByEmail.get(email));
  if (orderedUsers.some((user) => !user)) {
    throw new Error("Could not provision all load-test users");
  }
  const owner = orderedUsers[0]!;
  const workspace = await createWorkspace(owner.id, { name: `Load test ${runId}` });
  workspaceId = workspace.id;
  await prisma.workspaceMember.createMany({
    data: orderedUsers.slice(1).map((user) => ({
      workspaceId: workspace.id,
      userId: user!.id,
      role: "MEMBER" as const,
    })),
  });
  const project = await createProject(owner.id, {
    name: "50-user shared board",
    workspaceId: workspace.id,
  });
  const list = await prisma.boardList.findFirstOrThrow({
    where: { projectId: project.id, name: "To do" },
  });

  const cards = await Promise.all(orderedUsers.map((user, index) =>
    createTask(user!.id, {
      title: `Concurrent card ${index + 1}`,
      projectId: project.id,
      listId: list.id,
    }),
  ));
  await Promise.all(cards.map((card, index) =>
    moveTask(
      orderedUsers[index]!.id,
      card.id,
      list.id,
      (index * 17) % userCount,
    ),
  ));

  const boards = await Promise.all(orderedUsers.map((user) =>
    getProjectBoard(user!.id, project.id),
  ));
  const canonicalLists = boards[0]?.lists;
  if (!canonicalLists) throw new Error("No board snapshot was returned");
  for (const board of boards.slice(1)) {
    assert.deepEqual(board.lists, canonicalLists, "users observed different board states");
  }
  const finalCards = canonicalLists.find((item) => item.id === list.id)?.tasks ?? [];
  assert.equal(finalCards.length, userCount);
  assert.deepEqual(
    finalCards.map((card) => card.position),
    Array.from({ length: userCount }, (_, index) => index),
    "card positions are not unique and contiguous",
  );
  console.log(JSON.stringify({
    users: userCount,
    concurrentCreates: cards.length,
    concurrentMoves: cards.length,
    identicalSnapshots: boards.length,
    cardsWithConsistentPositions: finalCards.length,
    durationMs: Date.now() - startedAt,
    result: "passed",
  }, null, 2));
} finally {
  if (workspaceId) {
    await prisma.workspace.delete({ where: { id: workspaceId } });
  }
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
}
