
import express from "express";
import cors from "cors";
import helmet from "helmet";
import AppError from "./utils/AppError.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import errorMiddleware from "./middleware/error.middleware.js";
import cookieParser from "cookie-parser";
import userRoutes from "./routes/user.routes.js";
import workspaceRoutes from "./routes/workspace.routes.js";
import projectRoutes from "./routes/project.routes.js";
import taskRoutes from "./routes/task.routes.js";
import collaborationRoutes from "./routes/collaboration.routes.js";

const app = express();
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new AppError("Origin is not allowed", 403));
  },
  credentials: true,
}));

app.use((req, _res, next) => {
  const origin = req.get("origin");
  if (
    ["GET", "HEAD", "OPTIONS"].includes(req.method) ||
    !origin ||
    allowedOrigins.has(origin)
  ) {
    next();
    return;
  }
  next(new AppError("Origin is not allowed", 403));
});

// Body parser
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
// API Routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api", collaborationRoutes);

// Global Error Middleware (must be last)
app.use(errorMiddleware);

export default app;
