import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redisClient } from "../config/redis.js";

let authLimiterMiddleware;
// ── Strict limiter for auth endpoints (Lazy Initialized to ensure Redis is connected) ─────────────────────────
export const authLimiter = (req, res, next) => {
    if (!authLimiterMiddleware) {
        authLimiterMiddleware = rateLimit({
            windowMs: 15 * 60 * 1000,  // 15 minutes
            max: 10,                   // 10 attempts per window
            message: {
                success: false,
                message: "Too many attempts. Please try again after 15 minutes."
            },
            store: new RedisStore({
                sendCommand: (...args) => redisClient.sendCommand(args),
                prefix: "rl:auth:"
            })
        });
    }
    return authLimiterMiddleware(req, res, next);
};

let bookingLimiterMiddleware;
// ── Booking limiter — prevents seat hoarding (Lazy Initialized to ensure Redis is connected) ──────────────────
export const bookingLimiter = (req, res, next) => {
    if (!bookingLimiterMiddleware) {
        bookingLimiterMiddleware = rateLimit({
            windowMs: 60 * 1000,        // 1 minute
            max: 5,                     // 5 booking attempts per minute
            message: {
                success: false,
                message: "Too many booking attempts. Please slow down."
            },
            store: new RedisStore({
                sendCommand: (...args) => redisClient.sendCommand(args),
                prefix: "rl:booking:"
            })
        });
    }
    return bookingLimiterMiddleware(req, res, next);
};

let generalLimiterMiddleware;
// ── General API limiter (Lazy Initialized to ensure Redis is connected) ───────────────────────────────────────
export const generalLimiter = (req, res, next) => {
    if (!generalLimiterMiddleware) {
        generalLimiterMiddleware = rateLimit({
            windowMs: 60 * 1000,        // 1 minute
            max: 100,                   // 100 requests per minute
            message: {
                success: false,
                message: "Too many requests. Please slow down."
            },
            store: new RedisStore({
                sendCommand: (...args) => redisClient.sendCommand(args),
                prefix: "rl:general:"
            })
        });
    }
    return generalLimiterMiddleware(req, res, next);
};
