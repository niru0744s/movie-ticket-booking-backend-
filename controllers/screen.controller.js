import * as screenService from "../services/screen.service.js";

/**
 * Controller to create a screen + seat layout (Admin).
 */
export const createScreenController = async (req, res, next) => {
    try {
        const { theatreId } = req.params;
        const screen = await screenService.createScreen(theatreId, req.body);
        return res.status(201).json({
            success: true,
            message: "Screen created and seats auto-generated successfully",
            screen
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to list screens for a theatre (Public).
 */
export const listScreensController = async (req, res, next) => {
    try {
        const { theatreId } = req.params;
        const screens = await screenService.listScreens(theatreId);
        return res.status(200).json({
            success: true,
            count: screens.length,
            screens
        });
    } catch (err) {
        return res.status(404).json({ error: err.message });
    }
};
