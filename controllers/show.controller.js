import * as showService from "../services/show.service.js";
import * as adminService from "../services/admin.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/**
 * Controller to create a new show (Admin).
 */
export const createShowController = async (req, res, next) => {
    try {
        const show = await showService.createShow(req.body);
        return res.status(201).json({
            success: true,
            message: "Show created and seats populated successfully",
            show
        });
    } catch (err) {
        if (err.message.includes("Overlap")) {
            return res.status(409).json({ error: err.message });
        }
        next(err);
    }
};

/**
 * Controller to list active shows with filters (Public).
 */
export const listShowsController = async (req, res, next) => {
    try {
        const { movieId, city, date } = req.query;
        const shows = await showService.listShows({ movieId, city, date });
        return res.status(200).json({
            success: true,
            count: shows.length,
            shows
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to get show details with pricing (Public).
 */
export const getShowByIdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const show = await showService.getShowById(id);
        return res.status(200).json({
            success: true,
            show
        });
    } catch (err) {
        return res.status(404).json({ error: err.message });
    }
};

export const getShowSeatsController = async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            return res.status(400).json({ error: "Show ID is required" });
        }

        const result = await showService.getShowSeats(id);
        return res.status(200).json(result);
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to hold seats for checkout.
 */
export const holdSeatsController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { seatIds } = req.body;
        const userId = req.user.id; // populated by verifyToken middleware

        if (!id) {
            return res.status(400).json({ error: "Show ID is required" });
        }
        if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
            return res.status(400).json({ error: "seatIds array is required and must not be empty" });
        }

        const result = await showService.holdSeats(id, seatIds, userId);
        return res.status(200).json(result);
    } catch (err) {
        if (err.message.includes("claimed") || err.message.includes("held") || err.message.includes("booked")) {
            return res.status(409).json({ error: err.message });
        }
        return res.status(400).json({ error: err.message });
    }
};

export const cancelShow = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await adminService.cancelShow(id);
    return res.status(200).json(result);
});
