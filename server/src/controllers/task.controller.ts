
import type { Request, Response, NextFunction } from "express";
import {
  createTask,
  getProjectTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from "../services/task.service.js";
import ApiResponse from "../utils/ApiResponse.js";

export async function createTaskController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const task = await createTask(res.locals.user.id, req.body);

    res.status(201).json(
      new ApiResponse({
        success: true,
        message: "Task created successfully",
        data: task,
      })
    );
  } catch (error) {
    next(error);
  }
}

export async function getProjectTasksController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const tasks = await getProjectTasks(
      res.locals.user.id,
      String(req.params.projectId)
    );

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Tasks fetched successfully",
        data: tasks,
      })
    );
  } catch (error) {
    next(error);
  }
}

export async function getTaskByIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const task = await getTaskById(
      res.locals.user.id,
      String(req.params.taskId)
    );

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Task fetched successfully",
        data: task,
      })
    );
  } catch (error) {
    next(error);
  }
}

export async function updateTaskController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const task = await updateTask(
      res.locals.user.id,
      String(req.params.taskId),
      req.body
    );

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Task updated successfully",
        data: task,
      })
    );
  } catch (error) {
    next(error);
  }
}

export async function deleteTaskController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    await deleteTask(res.locals.user.id, String(req.params.taskId));

    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Task deleted successfully",
        data: null,
      })
    );
  } catch (error) {
    next(error);
  }
}
