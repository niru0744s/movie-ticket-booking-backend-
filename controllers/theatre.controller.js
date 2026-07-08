import * as theatreService from "../services/theatre.service.js";

/**
 * Controller to create a new theatre (Admin).
 */
export const createTheatreController = async (req, res, next) => {
    try {
        const theatre = await theatreService.createTheatre(req.body);
        return res.status(201).json({
            success: true,
            message: "Theatre created successfully",
            theatre
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to list active theatres (Public).
 */
export const listTheatresController = async (req, res, next) => {
    try {
        const { city } = req.query;
        const theatres = await theatreService.listTheatres({ city });
        return res.status(200).json({
            success: true,
            count: theatres.length,
            theatres
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to get single theatre details with screens (Public).
 */
export const getTheatreByIdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const theatre = await theatreService.getTheatreById(id);
        return res.status(200).json({
            success: true,
            theatre
        });
    } catch (err) {
        return res.status(404).json({ error: err.message });
    }
};

/**
 * Controller to update theatre details (Admin).
 */
export const updateTheatreController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const theatre = await theatreService.updateTheatre(id, req.body);
        return res.status(200).json({
            success: true,
            message: "Theatre updated successfully",
            theatre
        });
    } catch (err) {
        return res.status(400).json({ error: err.message });
    }
};

/**
 * Controller to soft-delete a theatre (Admin).
 */
export const softDeleteTheatreController = async (req, res, next) => {
    try {
        const { id } = req.params;
        await theatreService.softDeleteTheatre(id);
        return res.status(200).json({
            success: true,
            message: "Theatre soft-deleted successfully"
        });
    } catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
