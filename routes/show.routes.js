import express from "express";
import {
    createShowController,
    listShowsController,
    getShowByIdController,
    getShowSeatsController,
    holdSeatsController,
    cancelShow
} from "../controllers/show.controller.js";
import { verifyToken, isAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.js";
import { createShowSchema } from "../validators/show.validator.js";

const router = express.Router();

// Public routes
router.get("/", listShowsController);
router.get("/:id", getShowByIdController);
router.get("/:id/seats", getShowSeatsController);

// Protected admin routes
router.post("/", verifyToken, isAdmin, validate(createShowSchema), createShowController);
router.post("/:id/cancel", verifyToken, isAdmin, cancelShow);

// Protected user routes
router.post("/:id/hold", verifyToken, holdSeatsController);

export default router;
