import { Router } from "express";
import { verifyToken, isAdmin } from "../middlewares/auth.middleware.js";
import * as adminController from "../controllers/admin.controller.js";

const router = Router();

// All admin routes require auth + admin role
router.use(verifyToken, isAdmin);

router.get("/stats", adminController.getStats);
router.get("/bookings", adminController.getAllBookings);
router.get("/shows/:id/report", adminController.getShowReport);

export default router;
