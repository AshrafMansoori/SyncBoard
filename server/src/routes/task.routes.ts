
import { Router } from "express";
import {
  createTaskController,
  archiveTaskController,
  getAssignedTasksController,
  getProjectTasksController,
  getTaskByIdController,
  moveTaskController,
  updateTaskController,
  deleteTaskController,
} from "../controllers/task.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import validate from "../middleware/validate.middleware.js";
import {
  archiveTaskSchema,
  createTaskSchema,
  deleteTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
} from "../validators/task.validator.js";

const router = Router();

// All task routes require authentication
router.use(authenticate);

// Create task
router.post("/", validate(createTaskSchema), createTaskController);

// Get all tasks of a project
router.get("/project/:projectId", getProjectTasksController);

// Get tasks assigned to the current user
router.get("/assigned", getAssignedTasksController);

// Get single task
router.get("/:taskId", getTaskByIdController);

// Update task
router.patch("/:taskId", validate(updateTaskSchema), updateTaskController);
router.patch("/:taskId/archive", validate(archiveTaskSchema), archiveTaskController);
router.post("/:taskId/move", validate(moveTaskSchema), moveTaskController);

// Delete task
router.delete("/:taskId", validate(deleteTaskSchema), deleteTaskController);

export default router;
