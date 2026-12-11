
import { Router } from "express";

import {
  acceptWorkspaceInvitationController,
  createWorkspaceController,
  createWorkspaceInvitationController,
  deleteWorkspaceController,
  getWorkspacesController,
  getWorkspaceMembersController,
  removeWorkspaceMemberController,
  updateWorkspaceController,
  updateWorkspaceMemberRoleController,
} from "../controllers/workspace.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";
import validate from "../middleware/validate.middleware.js";
import {
  acceptInvitationSchema,
  invitationSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
} from "../validators/workspace.validator.js";

const router = Router();

// All workspace routes require authentication
router.use(authenticate);

router.post("/invitations/accept", validate(acceptInvitationSchema), acceptWorkspaceInvitationController);
// Create workspace
router.post("/", createWorkspaceController);

// Get user's workspaces
router.get("/", getWorkspacesController);
router.patch("/:workspaceId", validate(updateWorkspaceSchema), updateWorkspaceController);
router.delete("/:workspaceId", deleteWorkspaceController);
router.get("/:workspaceId/members", getWorkspaceMembersController);
router.post("/:workspaceId/invitations", validate(invitationSchema), createWorkspaceInvitationController);
router.patch("/:workspaceId/members/:userId", validate(updateMemberRoleSchema), updateWorkspaceMemberRoleController);
router.delete("/:workspaceId/members/:userId", removeWorkspaceMemberController);

export default router;
