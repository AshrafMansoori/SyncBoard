
import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  signup,
  login,
  logout
} from "../controllers/auth.controller.js";

import validate from "../middleware/validate.middleware.js";
import {
  signupSchema,
  loginSchema,
} from "../validators/auth.validator.js";

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Try again later.",
    data: null,
  },
});

// Signup
router.post("/signup", authLimiter, validate(signupSchema), signup);

// Login
router.post("/login", authLimiter, validate(loginSchema), login);

router.post("/logout", logout);

export default router;
