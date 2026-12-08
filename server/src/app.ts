
import express from "express";
import cors from "cors";
import helmet from "helmet";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import errorMiddleware from "./middleware/error.middleware.js";
import cookieParser from "cookie-parser";

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: "http://localhost:5173"
}));

// Body parser
app.use(express.json());
app.use(cookieParser());
// API Routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);

// Global Error Middleware (must be last)
app.use(errorMiddleware);


export default app;
