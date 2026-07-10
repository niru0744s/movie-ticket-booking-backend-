import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import prisma from "./config/prisma.js";
import { connectRedis, redisClient } from "./config/redis.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./config/auth.js";
import { verifyToken, isAdmin } from "./middlewares/auth.middleware.js";
import showRouter from "./routes/show.routes.js";
import movieRouter from "./routes/movie.routes.js";
import theatreRouter from "./routes/theatre.routes.js";
import bookingRouter from "./routes/booking.routes.js";
import paymentRouter from "./routes/payment.routes.js";
import adminRouter from "./routes/admin.routes.js";
import { rawBody } from "./middlewares/rawBody.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { getGeneralLimiter, getAuthLimiter, getBookingLimiter, initRateLimiters } from "./middlewares/rateLimiter.js";

const app = express();

// Trust reverse proxy headers (crucial for Render and rate limiting)
app.set("trust proxy", 1);

// ── Security & Logging ────────────────────────────────────────
app.use(helmet());
app.use(morgan("dev"));
app.use(cors({ origin: process.env.CLIENT_URL || "*" }));

// ── Better Auth (before express.json) ────────────────────────
app.all("/api/auth/*splat", toNodeHandler(auth));

// ── Webhook raw body (before express.json) ───────────────────
app.use("/api/payments/webhook", rawBody);

// ── JSON parser ───────────────────────────────────────────────
app.use(express.json());

// ── Rate limiters ─────────────────────────────────────────────
app.use("/api", getGeneralLimiter);
app.use("/api/auth/sign-in", getAuthLimiter);
app.use("/api/auth/sign-up", getAuthLimiter);
app.use("/api/bookings/hold", getBookingLimiter);
app.use("/api/bookings", getBookingLimiter);

// ── Health check (verifying Database & Redis connectivity) ────
app.get("/health", async (req, res) => {
    const health = {
        status: "ok",
        timestamp: new Date(),
        services: {
            express: "up",
            database: "down",
            redis: "down"
        }
    };

    try {
        await prisma.$queryRaw`SELECT 1`;
        health.services.database = "up";
    } catch (err) {
        health.status = "error";
        health.services.database = `down (${err.message})`;
    }

    try {
        if (redisClient.isOpen) {
            const pong = await redisClient.ping();
            health.services.redis = pong === "PONG" ? "up" : `down (unexpected ping response: ${pong})`;
        } else {
            health.services.redis = "down (client not open)";
        }
    } catch (err) {
        health.status = "error";
        health.services.redis = `down (${err.message})`;
    }

    const statusCode = health.status === "ok" ? 200 : 500;
    res.status(statusCode).json(health);
});

// ── Routes ────────────────────────────────────────────────────
app.use("/api/movies", movieRouter);
app.use("/api/theatres", theatreRouter);
app.use("/api/shows", showRouter);
app.use("/api/bookings", bookingRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/admin", adminRouter);

// ── Test routes to verify auth middleware ─────────────────────
app.get("/api/test-protected", verifyToken, (req, res) => {
    res.json({
        message: "Success! You are authenticated.",
        user: req.user
    });
});

app.get("/api/test-admin", verifyToken, isAdmin, (req, res) => {
    res.json({
        message: "Success! You have admin rights.",
        user: req.user
    });
});

// ── 404 handler ───────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ success: false, message: "Route not found" });
});

// ── Global error handler (always last) ───────────────────────
app.use(errorHandler);

const startServer = async () => {
    // 1. Connect to Redis
    await connectRedis();

    // 2. Initialize rate limiters once Redis is ready
    initRateLimiters();

    app.listen(process.env.PORT || 8080, () => {
        console.log(`App is listening to port ${process.env.PORT || 8080}`);
    });
};

export default startServer;