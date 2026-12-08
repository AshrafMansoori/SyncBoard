
import type { Request, Response, NextFunction } from "express";

import {
  createWorkspace,
  getUserWorkspaces,
} from "../services/workspace.service.js";

import ApiResponse from "../utils/ApiResponse.js";

// CREATE WORKSPACE
export async function createWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = res.locals.user.id;

    const workspace = await createWorkspace(userId, req.body);

    res.status(201).json(
      new ApiResponse({
        success: true,
        message: "Workspace created successfully",
        data: workspace,
      })
    );
  } catch (error) {
    next(error);
  }
}

// GET USER WORKSPACES
export async function getWorkspacesController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = res.locals.user.id;

    const workspaces = await getUserWorkspaces(userId);

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Workspaces fetched successfully",
        data: workspaces,
      })
    );
  } catch (error) {
    next(error);
  }
}
