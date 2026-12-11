import argon2 from "argon2";
import { createHash } from "node:crypto";
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

export async function updateUserProfile(userId: string, name: string) {
  return prisma.user.update({
    where: { id: userId },
    data: { name },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
  });
}

export async function changeUserPassword(
  userId: string,
  sessionToken: string,
  currentPassword: string,
  newPassword: string,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });

  if (!user || !(await argon2.verify(user.password, currentPassword))) {
    throw new AppError("Current password is incorrect", 400);
  }

  const passwordHash = await argon2.hash(newPassword);
  const currentSessionHash = createHash("sha256").update(sessionToken).digest("hex");

  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({
      where: { id: userId },
      data: { password: passwordHash },
    });
    await transaction.session.deleteMany({
      where: {
        userId,
        tokenHash: { not: currentSessionHash },
      },
    });
  });
}
