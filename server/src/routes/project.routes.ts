import { Router } from "express";
import {
  createProjectController,
  createBoardListController,
  deleteBoardListController,
  deleteProjectController,
  getProjectBoardController,
  getWorkspaceProjectsController,
  streamProjectEventsController,
  updateProjectController,
  updateBoardListController,
} from "../controllers/project.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import validate from "../middleware/validate.middleware.js";
import {
  createListSchema,
  createProjectSchema,
  updateListSchema,
  updateProjectSchema,
} from "../validators/project.validator.js";

const router = Router();

router.use(authenticate);

router.post("/", validate(createProjectSchema), createProjectController);
router.get("/workspace/:workspaceId", getWorkspaceProjectsController);
router.patch("/:projectId", validate(updateProjectSchema), updateProjectController);
router.delete("/:projectId", deleteProjectController);
router.get("/:projectId/board", getProjectBoardController);
router.get("/:projectId/events", streamProjectEventsController);
router.post("/:projectId/lists", validate(createListSchema), createBoardListController);
router.patch("/:projectId/lists/:listId", validate(updateListSchema), updateBoardListController);
router.delete("/:projectId/lists/:listId", deleteBoardListController);

export default router;