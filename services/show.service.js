import prisma from "../config/prisma.js";
import { redisClient } from "../config/redis.js";

/**
 * Creates a new show and auto-populates show_seat availability.
 * @param {Object} showData 
 * @returns {Promise<Object>} Created show
 */
export const createShow = async (showData) => {
    const { movieId, screenId, showTime: rawShowTime, regularPrice, premiumPrice, reclinerPrice } = showData;

    if (!movieId || !screenId || !rawShowTime || regularPrice === undefined || premiumPrice === undefined || reclinerPrice === undefined) {
        throw new Error("Missing required fields: movieId, screenId, showTime, regularPrice, premiumPrice, or reclinerPrice");
    }

    // 1. Validate movie exists and is active
    const movie = await prisma.movie.findUnique({ where: { id: movieId } });
    if (!movie || !movie.isActive) {
        throw new Error("Movie not found or has been deactivated");
    }

    // 2. Validate screen exists
    const screen = await prisma.screen.findUnique({ where: { id: screenId } });
    if (!screen) {
        throw new Error("Screen not found");
    }

    // 3. Calculate endTime
    const showTime = new Date(rawShowTime);
    const endTime = new Date(showTime.getTime() + movie.durationMins * 60 * 1000);

    // 4. Check time conflict on this screen
    const conflict = await prisma.show.findFirst({
        where: {
            screenId,
            status: { not: "CANCELLED" },
            OR: [
                { showTime: { lte: showTime }, endTime: { gt: showTime } },
                { showTime: { lt: endTime }, endTime: { gte: endTime } },
                { showTime: { gte: showTime }, endTime: { lte: endTime } }
            ]
        }
    });

    if (conflict) {
        throw new Error("Screen already booked for this time slot. Overlap detected.");
    }

    // 5. Create show & bulk populate show_seat rows inside a transaction
    return await prisma.$transaction(async (tx) => {
        const show = await tx.show.create({
            data: {
                movieId,
                screenId,
                showTime,
                endTime,
                regularPrice: parseInt(regularPrice, 10),
                premiumPrice: parseInt(premiumPrice, 10),
                reclinerPrice: parseInt(reclinerPrice, 10),
                status: "SCHEDULED"
            }
        });

        // Fetch all seats for this screen
        const seats = await tx.seat.findMany({
            where: { screenId }
        });

        // Bulk create show_seat rows — one per seat, all AVAILABLE
        if (seats.length > 0) {
            await tx.show_seat.createMany({
                data: seats.map(seat => ({
                    showId: show.id,
                    seatId: seat.id,
                    status: "AVAILABLE"
                }))
            });
        }

        return show;
    });
};

/**
 * Lists scheduled shows matching filters.
 * @param {Object} filters 
 * @returns {Promise<Array>} List of shows
 */
export const listShows = async (filters = {}) => {
    const { movieId, city, date } = filters;

    let dateFilter = undefined;
    if (date) {
        const start = new Date(date);
        start.setHours(0, 0, 0, 0);
        const end = new Date(date);
        end.setHours(23, 59, 59, 999);
        dateFilter = {
            gte: start,
            lte: end
        };
    }

    return await prisma.show.findMany({
        where: {
            status: { not: "CANCELLED" },
            movieId: movieId || undefined,
            screen: city ? {
                theatre: {
                    city: { equals: city, mode: "insensitive" }
                }
            } : undefined,
            showTime: dateFilter
        },
        include: {
            movie: {
                select: { title: true, durationMins: true, language: true }
            },
            screen: {
                include: {
                    theatre: {
                        select: { name: true, city: true }
                    }
                }
            }
        },
        orderBy: {
            showTime: "asc"
        }
    });
};

/**
 * Retrieves show details by ID.
 * @param {string} id 
 * @returns {Promise<Object>} Show details
 */
export const getShowById = async (id) => {
    const show = await prisma.show.findUnique({
        where: { id },
        include: {
            movie: true,
            screen: {
                include: { theatre: true }
            }
        }
    });

    if (!show || show.status === "CANCELLED") {
        throw new Error("Show not found or has been cancelled");
    }

    return show;
};

/**
 * Retrieves the seat layout for a show grouped by row, resolving expired locks on-read.
 * @param {string} showId 
 * @returns {Promise<Object>} Formatted grouped seat layout
 */
export const getShowSeats = async (showId) => {
    const show = await prisma.show.findUnique({
        where: { id: showId },
        include: {
            movie: { select: { title: true, durationMins: true } },
            screen: { select: { name: true } },
            showSeats: {
                include: {
                    seat: { select: { seatCode: true, row: true, number: true, type: true } }
                }
            }
        }
    });

    if (!show) {
        throw new Error("Show not found");
    }

    // Sort show seats by row and then seat number
    show.showSeats.sort((a, b) => {
        if (a.seat.row !== b.seat.row) {
            return a.seat.row.localeCompare(b.seat.row);
        }
        return a.seat.number - b.seat.number;
    });

    // Check-on-read for expired Redis holds
    const resolvedSeats = await Promise.all(
        show.showSeats.map(async (ss) => {
            if (ss.status === "HELD") {
                const exists = await redisClient.get(`seat:${showId}:${ss.seatId}`);
                if (!exists) {
                    // Expired hold — reset in DB asynchronously (fire-and-forget)
                    prisma.show_seat.update({
                        where: { id: ss.id },
                        data: { status: "AVAILABLE", bookingId: null }
                    }).catch(console.error);

                    return { ...ss, status: "AVAILABLE" };
                }
            }
            return ss;
        })
    );

    // Group seats by row for frontend rendering
    const seatsByRow = resolvedSeats.reduce((acc, ss) => {
        const row = ss.seat.row;
        if (!acc[row]) acc[row] = [];
        acc[row].push({
            seatId: ss.seatId,
            seatCode: ss.seat.seatCode,
            type: ss.seat.type,
            status: ss.status
        });
        return acc;
    }, {});

    return {
        showId,
        showTime: show.showTime,
        movie: show.movie,
        screen: show.screen,
        pricing: {
            REGULAR: show.regularPrice,
            PREMIUM: show.premiumPrice,
            RECLINER: show.reclinerPrice
        },
        seats: seatsByRow
    };
};

/**
 * Holds specified seats atomically for checkout flow.
 * @param {string} showId 
 * @param {string[]} seatIds 
 * @param {string} userId 
 * @returns {Promise<Object>} Success metadata
 */
export const holdSeats = async (showId, seatIds, userId) => {
    if (!seatIds || seatIds.length === 0) {
        throw new Error("No seats specified for reservation");
    }

    // 1. Fetch selected show seats
    const showSeats = await prisma.show_seat.findMany({
        where: {
            showId,
            seatId: { in: seatIds }
        }
    });

    if (showSeats.length !== seatIds.length) {
        throw new Error("One or more selected seats do not exist for this show");
    }

    // 2. Validate seat availability
    for (const ss of showSeats) {
        if (ss.status === "BOOKED") {
            throw new Error(`Seat ${ss.seatId} is already booked`);
        }
        if (ss.status === "HELD") {
            const redisKey = `seat:${showId}:${ss.seatId}`;
            const held = await redisClient.get(redisKey);
            if (held) {
                throw new Error(`Seat ${ss.seatId} is currently held by another customer`);
            }
        }
    }

    // 3. Atomically acquire locks in Redis
    const acquiredKeys = [];
    try {
        for (const seatId of seatIds) {
            const redisKey = `seat:${showId}:${seatId}`;
            const result = await redisClient.set(redisKey, userId, {
                NX: true,
                EX: 600 // 10-minute hold
            });

            if (!result) {
                throw new Error("One or more seats were just claimed by another user. Please try again.");
            }
            acquiredKeys.push(redisKey);
        }

        // 4. Update status in Postgres via transaction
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
            message: "Seats held successfully",
            expiresAt: new Date(Date.now() + 600 * 1000)
        };
    } catch (err) {
        // Rollback any successfully set Redis keys if database transaction or subsequent key sets failed
        if (acquiredKeys.length > 0) {
            await redisClient.del(acquiredKeys);
        }
        throw err;
    }
};
