/**
 * Middleware to capture raw unparsed body from incoming request stream.
 * Critical for verifying third-party webhook signatures (e.g. Razorpay).
 */
export function rawBody(req, res, next) {
    let data = "";
    req.on("data", (chunk) => {
        data += chunk;
    });
    req.on("end", () => {
        req.rawBody = data;
        next();
    });
}
