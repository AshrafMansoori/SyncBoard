
import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";


function validate(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      return res.status(400).json({
        success: false,
        message: "Validation failed",
        data: errors,
      });
    }

    req.body = result.data;
    next();
  };
}

export default validate;
