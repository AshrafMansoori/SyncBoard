
import type { Request, Response, NextFunction } from "express";

import {
  acceptWorkspaceInvitation,
  createWorkspace,
  createWorkspaceInvitation,
  deleteWorkspace,
  getUserWorkspaces,
  getWorkspaceMembers,
  removeWorkspaceMember,
  updateWorkspace,
  updateWorkspaceMemberRole,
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

export async function getWorkspaceMembersController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const members = await getWorkspaceMembers(
      res.locals.user.id,
      String(req.params.workspaceId)
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Workspace members fetched successfully",
      data: members,
    }));
  } catch (error) {
    next(error);
  }
}

export async function updateWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const workspace = await updateWorkspace(
      res.locals.user.id,
      String(req.params.workspaceId),
      req.body,
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Workspace updated successfully",
      data: workspace,
    }));
  } catch (error) {
    next(error);
  }
}

export async function deleteWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    await deleteWorkspace(res.locals.user.id, String(req.params.workspaceId));
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Workspace deleted successfully",
      data: null,
    }));
  } catch (error) {
    next(error);
  }
}

export async function createWorkspaceInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const invitation = await createWorkspaceInvitation(
      res.locals.user.id,
      String(req.params.workspaceId),
      req.body
    );
    res.status(201).json(new ApiResponse({
      success: true,
      message: "Invitation created successfully",
      data: invitation,
    }));
  } catch (error) {
    next(error);
  }
}

export async function acceptWorkspaceInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const membership = await acceptWorkspaceInvitation(
      res.locals.user.id,
      req.body.token
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Workspace invitation accepted",
      data: membership,
    }));
  } catch (error) {
    next(error);
  }
}

export async function updateWorkspaceMemberRoleController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const member = await updateWorkspaceMemberRole(
      res.locals.user.id,
      String(req.params.workspaceId),
      String(req.params.userId),
      req.body.role
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Member role updated",
      data: member,
    }));
  } catch (error) {
    next(error);
  }
}

export async function removeWorkspaceMemberController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    await removeWorkspaceMember(
      res.locals.user.id,
      String(req.params.workspaceId),
      String(req.params.userId)
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Workspace member removed",
      data: null,
    }));
  } catch (error) {
    next(error);
  }
}
