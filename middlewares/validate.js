import { ZodError } from "zod";

// Wraps a Zod schema — validates req.body before controller runs
export const validate = (schema) => (req, res, next) => {
    try {
        req.body = schema.parse(req.body); // also strips unknown fields
        next();
    } catch (err) {
        if (err instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: err.errors.map(e => ({
                    field: e.path.join("."),
                    message: e.message
                }))
            });
        }
        next(err);
    }
};
