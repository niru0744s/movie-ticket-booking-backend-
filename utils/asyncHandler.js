/**
 * Helper middleware to catch errors from async controller handlers and pass them to Express error handler.
 */
export const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};
