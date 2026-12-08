
import { Router } from "express";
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

// Signup
router.post("/signup", validate(signupSchema), signup);

// Login
router.post("/login", validate(loginSchema), login);

router.post("/logout", logout);

export default router;
