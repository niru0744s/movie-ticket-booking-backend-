import { auth } from "../config/auth.js";
import { fromNodeHeaders } from "better-auth/node";

// Middleware to verify session tokens
export const verifyToken = async (req, res, next) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers)
        });

        if (!session) {
            console.warn("[Auth Middleware Warning] Active session not found. Incoming headers:", req.headers);
            return res.status(401).json({ error: "Unauthorized. Active session not found." });
        }

        // Attach user and session context to request
        req.user = session.user;
        req.session = session.session;

        next();
    } catch (err) {
        console.error("[Auth Middleware Error]", err.message);
        return res.status(500).json({ error: "Authentication check failed" });
    }
};

// Middleware to check if user has admin privileges
export const isAdmin = (req, res, next) => {
    console.log(req.user);
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ error: "Forbidden. Admin access required." });
    }
    next();
};
