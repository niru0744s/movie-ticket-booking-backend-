import prisma from "../config/prisma.js";
import { redisClient } from "../config/redis.js";
import { razorpay } from "../config/razorpay.js";
import crypto from "crypto";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY || "re_placeholder");

/**
 * Temporarily locks seats in Redis and sets status to HELD in Postgres.
 * @param {Object} holdData 
 * @param {string} userId 
 * @returns {Promise<Object>} Hold details
 */
export const holdBookingSeats = async (holdData, userId) => {
    const { showId, seatIds } = holdData;

    if (!showId || !seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
        throw new Error("Missing required fields: showId or seatIds (must be a non-empty array)");
    }

    // 1. Validate show exists and status is SCHEDULED
    const show = await prisma.show.findUnique({
        where: { id: showId }
    });
    if (!show) {
        throw new Error("Show not found");
    }
    if (show.status !== "SCHEDULED") {
        throw new Error("Show is no longer scheduled or open for bookings");
    }

    // 2. Validate max seat limit (max 6 seats per booking)
    if (seatIds.length > 6) {
        throw new Error("You cannot reserve more than 6 seats per transaction");
    }

    // 3. Fetch selected show seats
    const showSeats = await prisma.show_seat.findMany({
        where: {
            showId,
            seatId: { in: seatIds }
        }
    });

    if (showSeats.length !== seatIds.length) {
        throw new Error("One or more selected seats do not belong to this show");
    }

    // 4. Verify availability (incorporating Check-on-Read for expired HELD seats)
    for (const ss of showSeats) {
        if (ss.status === "BOOKED") {
            throw new Error(`Seat ${ss.seatId} is already booked`);
        }
        if (ss.status === "HELD") {
            const redisKey = `seat:${showId}:${ss.seatId}`;
            const exists = await redisClient.get(redisKey);
            if (exists) {
                const err = new Error("Seat is no longer available");
                err.statusCode = 409;
                throw err;
            }
        }
    }

    // 5. Atomic Redis lock acquisition loop with instant rollback
    const lockedSoFar = [];
    try {
        for (const seatId of seatIds) {
            const redisKey = `seat:${showId}:${seatId}`;
            const acquired = await redisClient.set(redisKey, userId, {
                NX: true,
                EX: 600 // 10-minute hold time
            });

            if (!acquired) {
                // Concurrency clash: rollback all previously locked keys in this request
                for (const lockedSeatId of lockedSoFar) {
                    await redisClient.del(`seat:${showId}:${lockedSeatId}`);
                }
                const err = new Error("Seat is no longer available");
                err.statusCode = 409;
                throw err;
            }
            lockedSoFar.push(seatId);
        }

        // 6. Bulk update status to HELD in Postgres via Prisma transaction
        await prisma.$transaction(
            showSeats.map(ss =>
                prisma.show_seat.update({
                    where: { id: ss.id },
                    data: { status: "HELD" }
                })
            )
        );

        return {
            success: true,
            holdExpiresAt: new Date(Date.now() + 600 * 1000).toISOString(),
            seats: seatIds,
            message: "Seats held for 10 minutes. Complete payment before expiry."
        };
    } catch (err) {
        if (err.statusCode !== 409 && lockedSoFar.length > 0) {
            for (const lockedSeatId of lockedSoFar) {
                await redisClient.del(`seat:${showId}:${lockedSeatId}`);
            }
        }
        throw err;
    }
};

/**
 * Creates a pending booking and corresponding Razorpay Order.
 * @param {Object} bookingData 
 * @param {string} userId 
 * @returns {Promise<Object>} Razorpay order metadata
 */
export const createBooking = async (bookingData, userId) => {
    const { showId, seatIds } = bookingData;

    if (!showId || !seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
        throw new Error("Missing required fields: showId or seatIds");
    }

    // 1. Verify each seatId is still HELD in Redis by THIS user
    for (const seatId of seatIds) {
        const redisKey = `seat:${showId}:${seatId}`;
        const heldBy = await redisClient.get(redisKey);
        if (!heldBy || heldBy !== userId) {
            const err = new Error("Seat hold has expired or belongs to another user. Please select seats again.");
            err.statusCode = 400;
            throw err;
        }
    }

    // 2. Fetch show and show seats
    const show = await prisma.show.findUnique({
        where: { id: showId },
        include: { movie: true }
    });
    if (!show) {
        throw new Error("Show not found");
    }

    const showSeats = await prisma.show_seat.findMany({
        where: {
            showId,
            seatId: { in: seatIds }
        },
        include: { seat: true }
    });

    // 3. Calculate totalAmount based on pricing matrix
    let totalAmount = 0;
    for (const ss of showSeats) {
        const type = ss.seat.type;
        if (type === "REGULAR") {
            totalAmount += show.regularPrice;
        } else if (type === "PREMIUM") {
            totalAmount += show.premiumPrice;
        } else if (type === "RECLINER") {
            totalAmount += show.reclinerPrice;
        } else {
            totalAmount += show.regularPrice; // fallback
        }
    }

    // Generate a booking UUID beforehand to use as receipt
    const bookingId = crypto.randomUUID();

    // 4. Create Razorpay order
    const order = await razorpay.orders.create({
        amount: totalAmount, // already in lowest currency unit (paise)
        currency: "INR",
        receipt: bookingId
    });

    // 5. Create Booking record with status PENDING in database
    const booking = await prisma.$transaction(async (tx) => {
        // Create booking
        const createdBooking = await tx.booking.create({
            data: {
                id: bookingId,
                userId,
                showId,
                totalAmount,
                status: "PENDING",
                razorpayOrderId: order.id
            }
        });

        // Link show seats to this booking ID
        await Promise.all(
            showSeats.map(ss =>
                tx.show_seat.update({
                    where: { id: ss.id },
                    data: { bookingId: createdBooking.id }
                })
            )
        );

        return createdBooking;
    });

    // 6. Return Razorpay details to client
    const testPaymentId = "pay_TESTPAYMENT123";
    const testSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${order.id}|${testPaymentId}`)
        .digest("hex");

    return {
        success: true,
        bookingId: booking.id,
        razorpayOrderId: order.id,
        amount: order.amount,
        currency: order.currency,
        key: process.env.RAZORPAY_KEY_ID,
        message: "Booking initialized. Complete Razorpay checkout.",
        testPaymentId,
        testSignature
    };
};

/**
 * Lists the bookings belonging to the user.
 * @param {string} userId 
 * @returns {Promise<Array>} List of bookings
 */
export const listUserBookings = async (userId) => {
    return await prisma.booking.findMany({
        where: { userId },
        include: {
            show: {
                include: {
                    movie: { select: { title: true, durationMins: true, language: true } },
                    screen: { include: { theatre: { select: { name: true, city: true } } } }
                }
            },
            showSeats: {
                include: { seat: true }
            }
        },
        orderBy: {
            createdAt: "desc"
        }
    });
};

/**
 * Retrieves details of a single user booking.
 * @param {string} id 
 * @param {string} userId 
 * @returns {Promise<Object>} Booking details
 */
export const getBookingById = async (id, userId) => {
    const booking = await prisma.booking.findUnique({
        where: { id },
        include: {
            show: {
                include: {
                    movie: { select: { title: true, durationMins: true, language: true } },
                    screen: { include: { theatre: { select: { name: true, city: true } } } }
                }
            },
            showSeats: {
                include: { seat: true }
            }
        }
    });

    if (!booking || booking.userId !== userId) {
        throw new Error("Booking not found or access denied");
    }

    return booking;
};
