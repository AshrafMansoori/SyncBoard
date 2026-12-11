import type { Request, Response, NextFunction } from "express";
import ApiResponse from "../utils/ApiResponse.js";
import {
  addChecklistItem,
  createProjectLabel,
  createTaskComment,
  deleteChecklistItem,
  deleteBoardPresence,
  deleteProjectLabel,
  getBoardActivity,
  getBoardPresence,
  getProjectLabels,
  getTaskActivity,
  getTaskComments,
  listChecklistItems,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  setTaskLabels,
  undoLastBoardAction,
  updateBoardPresence,
  updateChecklistItem,
} from "../services/collaboration.service.js";

function respond(res: Response, message: string, data: unknown, status = 200) {
  return res.status(status).json(new ApiResponse({ success: true, message, data }));
}

export async function listProjectLabelsController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(res, "Labels fetched", await getProjectLabels(res.locals.user.id, String(req.params.projectId)));
  } catch (error) {
    next(error);
  }
}

export async function createProjectLabelController(req: Request, res: Response, next: NextFunction) {
  try {
    const label = await createProjectLabel(
      res.locals.user.id,
      String(req.params.projectId),
      req.body.name,
      req.body.color,
    );
    return respond(res, "Label created", label, 201);
  } catch (error) {
    next(error);
  }
}

export async function deleteProjectLabelController(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteProjectLabel(res.locals.user.id, String(req.params.projectId), String(req.params.labelId));
    return respond(res, "Label deleted", null);
  } catch (error) {
    next(error);
  }
}

export async function setTaskLabelsController(req: Request, res: Response, next: NextFunction) {
  try {
    const task = await setTaskLabels(
      res.locals.user.id,
      String(req.params.taskId),
      req.body.labelIds,
      req.body.expectedRevision,
    );
    return respond(res, "Card labels updated", task);
  } catch (error) {
    next(error);
  }
}

export async function listChecklistController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(
      res,
      "Checklist fetched",
      await listChecklistItems(res.locals.user.id, String(req.params.taskId)),
    );
  } catch (error) {
    next(error);
  }
}

export async function createChecklistController(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await addChecklistItem(
      res.locals.user.id,
      String(req.params.taskId),
      req.body.text,
      req.body.expectedRevision,
    );
    return respond(res, "Checklist item added", item, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateChecklistController(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await updateChecklistItem(
      res.locals.user.id,
      String(req.params.taskId),
      String(req.params.itemId),
      req.body,
      req.body.expectedRevision,
    );
    return respond(res, "Checklist item updated", item);
  } catch (error) {
    next(error);
  }
}

export async function deleteChecklistController(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteChecklistItem(
      res.locals.user.id,
      String(req.params.taskId),
      String(req.params.itemId),
      req.body.expectedRevision,
    );
    return respond(res, "Checklist item deleted", null);
  } catch (error) {
    next(error);
  }
}

export async function listCommentsController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(res, "Comments fetched", await getTaskComments(res.locals.user.id, String(req.params.taskId)));
  } catch (error) {
    next(error);
  }
}

export async function createCommentController(req: Request, res: Response, next: NextFunction) {
  try {
    const comment = await createTaskComment(
      res.locals.user.id,
      String(req.params.taskId),
      req.body.content,
      req.body.expectedRevision,
    );
    return respond(res, "Comment added", comment, 201);
  } catch (error) {
    next(error);
  }
}

export async function listBoardActivityController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(
      res,
      "Activity fetched",
      await getBoardActivity(res.locals.user.id, String(req.params.projectId)),
    );
  } catch (error) {
    next(error);
  }
}

export async function listTaskActivityController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(res, "Card history fetched", await getTaskActivity(res.locals.user.id, String(req.params.taskId)));
  } catch (error) {
    next(error);
  }
}

export async function undoBoardActionController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(
      res,
      "Your last action was undone",
      await undoLastBoardAction(res.locals.user.id, String(req.params.projectId)),
    );
  } catch (error) {
    next(error);
  }
}

export async function updatePresenceController(req: Request, res: Response, next: NextFunction) {
  try {
    await updateBoardPresence(
      res.locals.user.id,
      String(req.params.projectId),
      req.body.clientId,
      req.body.cardId,
      req.body.editing,
    );
    return respond(res, "Presence updated", null);
  } catch (error) {
    next(error);
  }
}

export async function deletePresenceController(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteBoardPresence(
      res.locals.user.id,
      String(req.params.projectId),
      String(req.params.clientId),
    );
    return respond(res, "Presence cleared", null);
  } catch (error) {
    next(error);
  }
}

export async function listNotificationsController(_req: Request, res: Response, next: NextFunction) {
  try {
    return respond(res, "Notifications fetched", await listNotifications(res.locals.user.id));
  } catch (error) {
    next(error);
  }
}

export async function markNotificationReadController(req: Request, res: Response, next: NextFunction) {
  try {
    await markNotificationRead(res.locals.user.id, String(req.params.notificationId));
    return respond(res, "Notification marked read", null);
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsReadController(_req: Request, res: Response, next: NextFunction) {
  try {
    await markAllNotificationsRead(res.locals.user.id);
    return respond(res, "Notifications marked read", null);
  } catch (error) {
    next(error);
  }
}

export async function listBoardPresenceController(req: Request, res: Response, next: NextFunction) {
  try {
    return respond(
      res,
      "Presence fetched",
      await getBoardPresence(res.locals.user.id, String(req.params.projectId)),
    );
  } catch (error) {
    next(error);
  }
}
