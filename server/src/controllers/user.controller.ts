import type { Request, Response, NextFunction } from "express";
import {
  changeUserPassword,
  updateUserProfile,
} from "../services/user.service.js";
import ApiResponse from "../utils/ApiResponse.js";
import AppError from "../utils/AppError.js";

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = await updateUserProfile(res.locals.user.id, req.body.name);
    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Profile updated successfully",
        data: user,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function updatePassword(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const sessionToken = req.cookies?.syncboard_session;
    if (!sessionToken) {
      throw new AppError("Please log in to update your password", 401);
    }

    await changeUserPassword(
      res.locals.user.id,
      sessionToken,
      req.body.currentPassword,
      req.body.newPassword,
    );
    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Password updated successfully",
      }),
    );
  } catch (error) {
    next(error);
  }
}
