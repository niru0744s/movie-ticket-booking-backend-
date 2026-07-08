import * as adminService from "../services/admin.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const getStats = asyncHandler(async (req, res) => {
    const stats = await adminService.getStats();
    return res.status(200).json({
        success: true,
        stats
    });
});

export const getAllBookings = asyncHandler(async (req, res) => {
    const { page, limit, status } = req.query;
    const result = await adminService.getAllBookings({ page, limit, status });
    return res.status(200).json({
        success: true,
        ...result
    });
});

export const getShowReport = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const report = await adminService.getShowReport(id);
    return res.status(200).json({
        success: true,
        report
    });
});
