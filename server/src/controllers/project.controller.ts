import type { Request, Response, NextFunction } from "express";
import {
    createProject,
    getWorkspaceProjects,
} from "../services/project.service.js";
import ApiResponse from "../utils/ApiResponse.js";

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

        const projects = await getWorkspaceProjects(userId, workspaceId);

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