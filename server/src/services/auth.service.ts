
import argon2 from "argon2";
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

interface SignupInput {
  name: string;
  email: string;
  password: string;
}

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

  // 2. Hash the password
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
