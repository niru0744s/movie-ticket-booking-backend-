/**
 * Custom API Error class to manage operational HTTP errors.
 */
export class ApiError extends Error {
    constructor(statusCode, message, errorCode = null) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        this.errorCode = errorCode;
    }
}
