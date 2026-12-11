import "dotenv/config";
import argon2 from "argon2";
import prisma from "../src/config/prisma.js";

const demoPassword = process.env.DEMO_PASSWORD;
if (!demoPassword || demoPassword.length < 16) {
  throw new Error("Set DEMO_PASSWORD to a strong value of at least 16 characters.");
}

const demoUsers = [
  { role: "OWNER" as const, email: process.env.DEMO_OWNER_EMAIL || "demo-owner@syncboard.local", name: "Demo Owner" },
  { role: "ADMIN" as const, email: process.env.DEMO_ADMIN_EMAIL || "demo-admin@syncboard.local", name: "Demo Admin" },
  { role: "MEMBER" as const, email: process.env.DEMO_MEMBER_EMAIL || "demo-member@syncboard.local", name: "Demo Member" },
  { role: "VIEWER" as const, email: process.env.DEMO_VIEWER_EMAIL || "demo-viewer@syncboard.local", name: "Demo Viewer" },
];

try {
  const password = await argon2.hash(demoPassword);
  const users = [];
  for (const demoUser of demoUsers) {
    users.push(await prisma.user.upsert({
      where: { email: demoUser.email.toLowerCase() },
      update: { name: demoUser.name, password },
      create: { email: demoUser.email.toLowerCase(), name: demoUser.name, password },
      select: { id: true },
    }));
  }

  const owner = users[0];
  if (!owner) throw new Error("Could not provision the demo owner.");
  let workspace = await prisma.workspace.findFirst({
    where: { name: "SyncBoard Demo", ownerId: owner.id },
    select: { id: true },
  });
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: { name: "SyncBoard Demo", ownerId: owner.id },
      select: { id: true },
    });
  }
  for (const [index, user] of users.entries()) {
    await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: workspace.id,
          userId: user.id,
        },
      },
      update: { role: demoUsers[index]!.role },
      create: {
        workspaceId: workspace.id,
        userId: user.id,
        role: demoUsers[index]!.role,
      },
    });
  }

  const existingBoard = await prisma.project.findFirst({
    where: { workspaceId: workspace.id, name: "Demo Team Board" },
    select: { id: true },
  });
  if (!existingBoard) {
    await prisma.project.create({
      data: {
        name: "Demo Team Board",
        description: "A shared board for trying SyncBoard with each workspace role.",
        workspaceId: workspace.id,
        lists: {
          create: [
            { name: "To do", position: 0 },
            { name: "In progress", position: 1 },
            { name: "Done", position: 2 },
          ],
        },
      },
    });
  }
  console.log(JSON.stringify({
    workspace: "SyncBoard Demo",
    users: demoUsers.map(({ role, email }) => ({ role, email })),
    password: "Read DEMO_PASSWORD from your deployment secret store.",
  }, null, 2));
} finally {
  await prisma.$disconnect();
}
