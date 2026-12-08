
import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import ApiResponse from "../utils/ApiResponse.js";

const router = Router();

// Get logged-in user's profile
router.get("/me", authenticate, (req, res) => {
  res.status(200).json(
    new ApiResponse({
      success: true,
      message: "User profile fetched successfully",
      data: res.locals.user,
    })
  );
});

export default router;
