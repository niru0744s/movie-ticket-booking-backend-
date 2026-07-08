import express from "express";
import {
    holdBookingSeatsController,
    createBookingController,
    listUserBookingsController,
    getBookingByIdController,
    cancelBookingController
} from "../controllers/booking.controller.js";
import { verifyToken } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.js";
import { holdSeatsSchema, createBookingSchema } from "../validators/booking.validator.js";

const router = express.Router();

// Protected user booking paths
router.post("/hold", verifyToken, validate(holdSeatsSchema), holdBookingSeatsController);
router.post("/", verifyToken, validate(createBookingSchema), createBookingController);
router.get("/", verifyToken, listUserBookingsController);
router.get("/:id", verifyToken, getBookingByIdController);
router.post("/:id/cancel", verifyToken, cancelBookingController);

export default router;
