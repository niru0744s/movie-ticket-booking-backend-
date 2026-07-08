import express from "express";
import {
    createMovieController,
    listMoviesController,
    getMovieByIdController,
    updateMovieController,
    softDeleteMovieController
} from "../controllers/movie.controller.js";
import { verifyToken, isAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.js";
import { createMovieSchema, updateMovieSchema } from "../validators/movie.validator.js";

const router = express.Router();

// Public routes
router.get("/", listMoviesController);
router.get("/:id", getMovieByIdController);

// Protected admin routes
router.post("/", verifyToken, isAdmin, validate(createMovieSchema), createMovieController);
router.put("/:id", verifyToken, isAdmin, validate(updateMovieSchema), updateMovieController);
router.delete("/:id", verifyToken, isAdmin, softDeleteMovieController);

export default router;
