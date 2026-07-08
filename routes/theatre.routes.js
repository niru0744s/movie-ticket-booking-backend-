import express from "express";
import {
    createTheatreController,
    listTheatresController,
    getTheatreByIdController,
    updateTheatreController,
    softDeleteTheatreController
} from "../controllers/theatre.controller.js";
import { verifyToken, isAdmin } from "../middlewares/auth.middleware.js";
import {
    createScreenController,
    listScreensController
} from "../controllers/screen.controller.js";

const router = express.Router();

// Public routes
router.get("/", listTheatresController);
router.get("/:id", getTheatreByIdController);
router.get("/:theatreId/screens", listScreensController);

// Protected admin routes
router.post("/", verifyToken, isAdmin, createTheatreController);
router.put("/:id", verifyToken, isAdmin, updateTheatreController);
router.delete("/:id", verifyToken, isAdmin, softDeleteTheatreController);

// Protected admin screen setup route
router.post("/:theatreId/screens", verifyToken, isAdmin, createScreenController);

export default router;
