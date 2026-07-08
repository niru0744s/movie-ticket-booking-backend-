import * as bookingService from "../services/booking.service.js";
import * as paymentService from "../services/payment.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/**
 * Controller to hold seats for checkout (temporary reservation).
 */
export const holdBookingSeatsController = async (req, res, next) => {
    try {
        const userId = req.user.id; // populated by verifyToken middleware
        const result = await bookingService.holdBookingSeats(req.body, userId);
        return res.status(200).json(result);
    } catch (err) {
        if (err.statusCode === 409 || err.message.includes("available") || err.message.includes("booked")) {
            return res.status(409).json({ error: err.message });
        }
        return res.status(400).json({ error: err.message });
    }
};

/**
 * Controller to create a pending booking and initiate Razorpay checkout.
 */
export const createBookingController = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const result = await bookingService.createBooking(req.body, userId);
        return res.status(201).json(result);
    } catch (err) {
        if (err.statusCode === 400 || err.message.includes("expired") || err.message.includes("belongs")) {
            return res.status(400).json({ error: err.message });
        }
        next(err);
    }
};

/**
 * Controller to fetch listing of user bookings.
 */
export const listUserBookingsController = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const bookings = await bookingService.listUserBookings(userId);
        return res.status(200).json({
            success: true,
            count: bookings.length,
            bookings
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to fetch detailed booking status.
 */
export const getBookingByIdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const booking = await bookingService.getBookingById(id, userId);
        return res.status(200).json({
            success: true,
            booking
        });
    } catch (err) {
        return res.status(404).json({ error: err.message });
    }
};

/**
 * Controller to cancel a confirmed booking and trigger a full refund.
 */
export const cancelBookingController = asyncHandler(async (req, res) => {
    const result = await paymentService.cancelBooking(
        req.params.id,
        req.user.id
    );
    return res.status(200).json(result);
});
