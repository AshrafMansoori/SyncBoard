
import { Router } from "express";
import {
  createTaskController,
  getProjectTasksController,
  getTaskByIdController,
  updateTaskController,
  deleteTaskController,
} from "../controllers/task.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

// All task routes require authentication
router.use(authenticate);

// Create task
router.post("/", createTaskController);

// Get all tasks of a project
router.get("/project/:projectId", getProjectTasksController);

// Get single task
router.get("/:taskId", getTaskByIdController);

// Update task
router.patch("/:taskId", updateTaskController);

// Delete task
router.delete("/:taskId", deleteTaskController);

export default router;
