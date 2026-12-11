import type { Request, Response, NextFunction } from "express";
import {
    createProject,
    deleteProject,
    getWorkspaceProjects,
    updateProject,
} from "../services/project.service.js";
import {
    createBoardList,
    deleteBoardList,
    getProjectBoard,
    updateBoardList,
} from "../services/board.service.js";
import ApiResponse from "../utils/ApiResponse.js";
import prisma from "../config/prisma.js";
import {
    revokeBoardAccess,
    subscribeToBoard,
} from "../services/realtime.service.js";
import { readActiveBoardPresence } from "../services/collaboration.service.js";

export async function createProjectController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const userId = res.locals.user.id;
        const project = await createProject(userId, req.body);

        res.status(201).json(
            new ApiResponse({
                success: true,
                message: "Project created successfully",
                data: project,
            })
        );
    } catch (error) {
        next(error);
    }
}

export async function getWorkspaceProjectsController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const userId = res.locals.user.id;
        const workspaceId = req.params.workspaceId;

        if (typeof workspaceId !== "string") {
            throw new Error("Invalid workspace ID");
        }
        const projects = await getWorkspaceProjects(
            userId,
            workspaceId,
            req.query.includeArchived === "true"
        );

        res.status(200).json(
            new ApiResponse({
                success: true,
                message: "Projects fetched successfully",
                data: projects,
            })
        );
    } catch (error) {
        next(error);
    }
}

export async function updateProjectController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const project = await updateProject(
            res.locals.user.id,
            String(req.params.projectId),
            req.body
        );
        res.status(200).json(new ApiResponse({
            success: true,
            message: "Board updated successfully",
            data: project,
        }));
    } catch (error) {
        next(error);
    }
}

export async function deleteProjectController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        await deleteProject(res.locals.user.id, String(req.params.projectId));
        res.status(200).json(new ApiResponse({
            success: true,
            message: "Board deleted successfully",
            data: null,
        }));
    } catch (error) {
        next(error);
    }
}

export async function getProjectBoardController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const board = await getProjectBoard(
            res.locals.user.id,
            String(req.params.projectId),
            req.query.includeArchived === "true"
        );
        res.status(200).json(new ApiResponse({
            success: true,
            message: "Board fetched successfully",
            data: board,
        }));
    } catch (error) {
        next(error);
    }
}

export async function createBoardListController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        if (typeof req.body.name !== "string") {
            return res.status(400).json({ success: false, message: "List name is required" });
        }
        const list = await createBoardList(
            res.locals.user.id,
            String(req.params.projectId),
            req.body.name,
            typeof req.body.position === "number" ? req.body.position : undefined
        );
        res.status(201).json(new ApiResponse({
            success: true,
            message: "List created successfully",
            data: list,
        }));
    } catch (error) {
        next(error);
    }
}

export async function updateBoardListController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const list = await updateBoardList(
            res.locals.user.id,
            String(req.params.projectId),
            String(req.params.listId),
            req.body
        );
        res.status(200).json(new ApiResponse({
            success: true,
            message: "List updated successfully",
            data: list,
        }));
    } catch (error) {
        next(error);
    }
}

export async function deleteBoardListController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        await deleteBoardList(
            res.locals.user.id,
            String(req.params.projectId),
            String(req.params.listId)
        );
        res.status(200).json(new ApiResponse({
            success: true,
            message: "List deleted successfully",
            data: null,
        }));
    } catch (error) {
        next(error);
    }
}

export async function streamProjectEventsController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const user = res.locals.user as { id: string; name: string };
        const board = await getProjectBoard(user.id, String(req.params.projectId));

        res.status(200);
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders();
        res.write("retry: 1000\n\n");

        let lastRevision = board.revision;
        let lastPresence = "";
        let lastPresenceCleanup = 0;
        const cleanup = subscribeToBoard(
            board.id,
            { id: user.id, name: user.name },
            res
        );
        const keepAlive = setInterval(async () => {
            try {
                const currentBoard = await prisma.project.findFirst({
                    where: {
                        id: board.id,
                        workspace: {
                            members: { some: { userId: user.id } },
                        },
                    },
                    select: { revision: true },
                });
                if (!currentBoard) {
                    revokeBoardAccess(board.id, user.id);
                    return;
                }
                if (currentBoard.revision !== lastRevision) {
                    lastRevision = currentBoard.revision;
                    res.write(`event: board.changed\ndata: ${JSON.stringify({ type: "board.changed", projectId: board.id })}\n\n`);
                }
                const presence = await readActiveBoardPresence(board.id);
                const viewers = presence.map((entry) => ({
                    id: `${entry.userId}:${entry.clientId}`,
                    userId: entry.userId,
                    name: entry.userName,
                    cardId: entry.editing ? entry.cardId : null,
                    editing: entry.editing,
                }));
                const serializedPresence = JSON.stringify(viewers);
                if (serializedPresence !== lastPresence) {
                    lastPresence = serializedPresence;
                    res.write(`event: presence.changed\ndata: ${JSON.stringify({ viewers })}\n\n`);
                }
                if (Date.now() - lastPresenceCleanup >= 30_000) {
                    lastPresenceCleanup = Date.now();
                    await prisma.boardPresence.deleteMany({
                        where: { projectId: board.id, seenAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
                    });
                }
                res.write(": keepalive\n\n");
            } catch (error) {
                console.error("Could not verify board event access", error);
                res.end();
            }
        }, 1000);

        res.on("close", () => {
            clearInterval(keepAlive);
            cleanup();
        });
    } catch (error) {
        next(error);
    }
}