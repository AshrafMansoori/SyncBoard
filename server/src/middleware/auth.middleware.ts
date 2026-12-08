
import type { Request, Response, NextFunction } from "express";
import { createHash } from "node:crypto";
import prisma from "../config/prisma.js";
import AppError from "../utils/AppError.js";

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    // 1. Read session cookie
    const sessionToken = req.cookies?.syncboard_session;

    if (!sessionToken) {
      throw new AppError("Please log in to access this resource", 401);
    }

    // 2. Hash the received token
    const tokenHash = createHash("sha256")
      .update(sessionToken)
      .digest("hex");

    // 3. Find a valid session
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.expiresAt <= new Date()) {
      throw new AppError("Session is invalid or expired", 401);
    }

    // 4. Attach safe user information to the request
    res.locals.user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    };

    next();
  } catch (error) {
    next(error);
  }
}
