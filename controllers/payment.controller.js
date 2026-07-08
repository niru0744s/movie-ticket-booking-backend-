import * as paymentService from "../services/payment.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const verifyPayment = asyncHandler(async (req, res) => {
    const result = await paymentService.verifyPayment(req.body);
    res.status(200).json(result);
});

export const handleWebhook = asyncHandler(async (req, res) => {
    const signature = req.headers["x-razorpay-signature"];
    const result = await paymentService.handleWebhook(req.rawBody, signature);
    res.status(200).json(result);
});
