
import express from "express";
import cors from "cors";
import helmet from "helmet";

import healthRoutes from "./routes/health.routes.js";
import errorMiddleware from "./middleware/error.middleware.js";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: "http://localhost:5173"
}));

// Body parser
app.use(express.json());

// API Routes
app.use("/api/health", healthRoutes);

// Global Error Middleware (must be last)
app.use(errorMiddleware);

export default app;
