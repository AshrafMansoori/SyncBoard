
import type { Request, Response, NextFunction } from "express";
import {
  createTask,
  archiveTask,
  getAssignedTasks,
  getProjectTasks,
  getTaskById,
  updateTask,
  moveTask,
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

export async function getAssignedTasksController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const tasks = await getAssignedTasks(res.locals.user.id);
    res.status(200).json(
      new ApiResponse({
        success: true,
        message: "Assigned tasks fetched successfully",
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

export async function moveTaskController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { listId, position, expectedRevision } = req.body as {
      listId?: unknown;
      position?: unknown;
      expectedRevision?: unknown;
    };
    if (
      typeof listId !== "string" ||
      typeof position !== "number" ||
      (expectedRevision !== undefined && typeof expectedRevision !== "number")
    ) {
      return res.status(400).json({
        success: false,
        message: "A destination list, position, and optional revision are required",
      });
    }
    const task = await moveTask(
      res.locals.user.id,
      String(req.params.taskId),
      listId,
      position,
      expectedRevision,
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: "Card moved successfully",
      data: task,
    }));
  } catch (error) {
    next(error);
  }
}

export async function archiveTaskController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (typeof req.body.archived !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "The archived field must be a boolean",
      });
    }
    const task = await archiveTask(
      res.locals.user.id,
      String(req.params.taskId),
      req.body.archived,
      req.body.expectedRevision,
    );
    res.status(200).json(new ApiResponse({
      success: true,
      message: req.body.archived ? "Card archived" : "Card restored",
      data: task,
    }));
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
    await deleteTask(
      res.locals.user.id,
      String(req.params.taskId),
      req.body.expectedRevision,
    );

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
