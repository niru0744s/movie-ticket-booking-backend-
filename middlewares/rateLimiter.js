import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redisClient } from "../config/redis.js";

let authLimiter;
let bookingLimiter;
let generalLimiter;

/**
 * Initializes the rate limiters after Redis has successfully connected.
 * Prevents ClientClosedError on startup and ERR_ERL_CREATED_IN_REQUEST_HANDLER.
 */
export const initRateLimiters = () => {
    authLimiter = rateLimit({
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

    bookingLimiter = rateLimit({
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

    generalLimiter = rateLimit({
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
};

// ── Wrapper Middlewares ──────────────────────────────────────────
export const getAuthLimiter = (req, res, next) => authLimiter(req, res, next);
export const getBookingLimiter = (req, res, next) => bookingLimiter(req, res, next);
export const getGeneralLimiter = (req, res, next) => generalLimiter(req, res, next);
