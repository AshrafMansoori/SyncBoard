import { Router } from "express";
import {
  createProjectController,
  getWorkspaceProjectsController,
} from "../controllers/project.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.post("/", createProjectController);
router.get("/workspace/:workspaceId", getWorkspaceProjectsController);

export default router;