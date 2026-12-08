
import type { Request, Response, NextFunction } from "express";
import AppError from "../utils/AppError.js";

function errorMiddleware(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  let statusCode = 500;
  let message = "Internal Server Error";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    data: null,
  });
}

export default errorMiddleware;
