import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import validate from "../middleware/validate.middleware.js";
import {
  checklistCreateSchema,
  checklistDeleteSchema,
  checklistUpdateSchema,
  commentCreateSchema,
  createLabelSchema,
  presenceSchema,
  setTaskLabelsSchema,
} from "../validators/collaboration.validator.js";
import {
  createChecklistController,
  createCommentController,
  createProjectLabelController,
  deletePresenceController,
  deleteChecklistController,
  deleteProjectLabelController,
  listBoardActivityController,
  listBoardPresenceController,
  listChecklistController,
  listCommentsController,
  listNotificationsController,
  listProjectLabelsController,
  listTaskActivityController,
  markAllNotificationsReadController,
  markNotificationReadController,
  setTaskLabelsController,
  undoBoardActionController,
  updatePresenceController,
  updateChecklistController,
} from "../controllers/collaboration.controller.js";

const router = Router();
router.use(authenticate);

router.get("/projects/:projectId/labels", listProjectLabelsController);
router.post("/projects/:projectId/labels", validate(createLabelSchema), createProjectLabelController);
router.delete("/projects/:projectId/labels/:labelId", deleteProjectLabelController);
router.get("/projects/:projectId/activity", listBoardActivityController);
router.post("/projects/:projectId/undo", undoBoardActionController);
router.get("/projects/:projectId/presence", listBoardPresenceController);
router.put("/projects/:projectId/presence", validate(presenceSchema), updatePresenceController);
router.delete("/projects/:projectId/presence/:clientId", deletePresenceController);

router.patch("/tasks/:taskId/labels", validate(setTaskLabelsSchema), setTaskLabelsController);
router.get("/tasks/:taskId/checklist", listChecklistController);
router.post("/tasks/:taskId/checklist", validate(checklistCreateSchema), createChecklistController);
router.patch("/tasks/:taskId/checklist/:itemId", validate(checklistUpdateSchema), updateChecklistController);
router.delete("/tasks/:taskId/checklist/:itemId", validate(checklistDeleteSchema), deleteChecklistController);
router.get("/tasks/:taskId/comments", listCommentsController);
router.post("/tasks/:taskId/comments", validate(commentCreateSchema), createCommentController);
router.get("/tasks/:taskId/activity", listTaskActivityController);

router.get("/notifications", listNotificationsController);
router.post("/notifications/read-all", markAllNotificationsReadController);
router.patch("/notifications/:notificationId/read", markNotificationReadController);

export default router;
