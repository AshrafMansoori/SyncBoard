
import argon2 from "argon2";
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";
import { randomBytes, createHash } from "node:crypto";

// Signup input type
interface SignupInput {
  name: string;
  email: string;
  password: string;
}

// Login input type
interface LoginInput {
  email: string;
  password: string;
}

// ==========================================
// SIGNUP USER
// ==========================================

export async function signupUser(data: SignupInput) {
  // 1. Check whether email already exists
  const existingUser = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  if (existingUser) {
    throw new AppError("Email already exists", 409);
  }

  // 2. Hash the password using Argon2
  const hashedPassword = await argon2.hash(data.password);

  // 3. Create user in database
  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashedPassword,
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
  });

  // 4. Return safe user data
  return user;
}

// ==========================================
// LOGIN USER
// ==========================================

export async function loginUser(data: LoginInput) {
  // 1. Find user by email
  const user = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  // 2. Verify password
  const isPasswordValid = await argon2.verify(
    user.password,
    data.password
  );

  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401);
  }

  // 3. Generate secure random session token
  const sessionToken = randomBytes(32).toString("hex");

  // 4. Hash session token
  const tokenHash = createHash("sha256")
    .update(sessionToken)
    .digest("hex");

  // 5. Set session expiry (7 days)
  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  );

  // 6. Store session in PostgreSQL
  await prisma.session.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt,
    },
  });

  // 7. Return user data and session token
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    },
    sessionToken,
    expiresAt,
  };
}



export async function logoutUser(sessionToken: string) {
  const tokenHash = createHash("sha256")
    .update(sessionToken)
    .digest("hex");

  await prisma.session.deleteMany({
    where: {
      tokenHash,
    },
  });
}
