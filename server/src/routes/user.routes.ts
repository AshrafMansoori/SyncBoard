
import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import ApiResponse from "../utils/ApiResponse.js";
import validate from "../middleware/validate.middleware.js";
import { updatePassword, updateProfile } from "../controllers/user.controller.js";
import {
  changePasswordSchema,
  updateProfileSchema,
} from "../validators/user.validator.js";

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

router.patch("/me", authenticate, validate(updateProfileSchema), updateProfile);
router.put("/me/password", authenticate, validate(changePasswordSchema), updatePassword);

export default router;
