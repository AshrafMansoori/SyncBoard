
import { Router } from "express";

import {
  createWorkspaceController,
  getWorkspacesController,
} from "../controllers/workspace.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

// All workspace routes require authentication
router.use(authenticate);

// Create workspace
router.post("/", createWorkspaceController);

// Get user's workspaces
router.get("/", getWorkspacesController);

export default router;
