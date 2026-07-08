import { Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware.js";
import * as paymentController from "../controllers/payment.controller.js";

const router = Router();

// Client calls this after Razorpay checkout completes
router.post("/verify", verifyToken, paymentController.verifyPayment);

// Razorpay calls this automatically — no auth middleware
router.post("/webhook", paymentController.handleWebhook);

export default router;
