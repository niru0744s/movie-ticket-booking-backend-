/**
 * Global Error Handler middleware.
 * Formats custom operational errors and Prisma database errors for client responses.
 */
export function errorHandler(err, req, res, next) {
    // Known operational error (thrown by our code via ApiError)
    if (err.isOperational) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
            error: err.errorCode ?? null,
        });
    }

    // Prisma unique constraint violation (e.g. duplicate key/unique index)
    if (err.code === "P2002") {
        return res.status(409).json({
            success: false,
            message: "A record with this value already exists.",
        });
    }

    // Prisma record not found
    if (err.code === "P2025") {
        return res.status(404).json({
            success: false,
            message: "Record not found.",
        });
    }

    // Unknown error — log it, return generic message
    console.error("Unhandled error:", err);
    return res.status(500).json({
        success: false,
        message: "Internal server error.",
    });
}
