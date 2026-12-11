
import type { Request, Response, NextFunction } from "express";
import {
  signupUser,
  loginUser,
  logoutUser,
} from "../services/auth.service.js";
import ApiResponse from "../utils/ApiResponse.js";

// ==========================================
// SIGNUP CONTROLLER
// ==========================================

export async function signup(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = await signupUser(req.body);

    res.status(201).json(
      new ApiResponse({
        success: true,
        message: "User registered successfully",
        data: user,
      })
    );
  } catch (error) {
    next(error);
  }
}

// ==========================================
// LOGIN CONTROLLER
// ==========================================

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = await loginUser(req.body);

    // Set HTTP-only session cookie
    res.cookie("syncboard_session", result.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Login successful",
        data: {
          user: result.user,
          expiresAt: result.expiresAt,
        },
      })
    );
  } catch (error) {
    next(error);
  }
}


export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const sessionToken = req.cookies?.syncboard_session;

    if (sessionToken) {
      await logoutUser(sessionToken);
    }

    res.clearCookie("syncboard_session", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    });

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Logged out successfully",
      })
    );
  } catch (error) {
    next(error);
  }
}

