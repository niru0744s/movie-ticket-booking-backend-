import prisma from "../config/prisma.js";
import { razorpay } from "../config/razorpay.js";
import { ApiError } from "../utils/ApiError.js";
import { sendShowCancelledEmail } from "./email.service.js";

// ─────────────────────────────────────────────────────────────
// 1. DASHBOARD STATS
// ─────────────────────────────────────────────────────────────
export async function getStats() {
    const [
        totalBookings,
        confirmedBookings,
        totalRevenueResult,
        totalMovies,
        totalShows,
        recentBookings,
    ] = await Promise.all([
        prisma.booking.count(),

        prisma.booking.count({
            where: { status: "CONFIRMED" }
        }),

        prisma.booking.aggregate({
            where:   { status: "CONFIRMED" },
            _sum:    { totalAmount: true }
        }),

        prisma.movie.count({
            where: { isActive: true }
        }),

        prisma.show.count({
            where: { status: "SCHEDULED" }
        }),

        // Last 5 bookings
        prisma.booking.findMany({
            take:    5,
            orderBy: { createdAt: "desc" },
            include: {
                user: { select: { name: true, email: true } },
                show: { include: { movie: { select: { title: true } } } },
            }
        }),
    ]);

    return {
        totalBookings,
        confirmedBookings,
        cancelledBookings:  totalBookings - confirmedBookings,
        totalRevenue:       totalRevenueResult._sum.totalAmount ?? 0,
        totalMovies,
        upcomingShows:      totalShows,
        recentBookings,
    };
}

// ─────────────────────────────────────────────────────────────
// 2. ALL BOOKINGS — PAGINATED
// ─────────────────────────────────────────────────────────────
export async function getAllBookings({ page = 1, limit = 20, status }) {
    const skip  = (page - 1) * limit;
    const where = status ? { status } : {};

    const [bookings, total] = await Promise.all([
        prisma.booking.findMany({
            where,
            skip,
            take:    Number(limit),
            orderBy: { createdAt: "desc" },
            include: {
                user: { select: { name: true, email: true } },
                show: {
                    include: {
                        movie:  { select: { title: true } },
                        screen: { include: { theatre: { select: { name: true } } } }
                    }
                },
            }
        }),
        prisma.booking.count({ where }),
    ]);

    return {
        bookings,
        pagination: {
            total,
            page:       Number(page),
            limit:      Number(limit),
            totalPages: Math.ceil(total / limit),
        }
    };
}

// ─────────────────────────────────────────────────────────────
// 3. SHOW REPORT
// ─────────────────────────────────────────────────────────────
export async function getShowReport(showId) {
    const show = await prisma.show.findUnique({
        where:   { id: showId },
        include: {
            movie:  { select: { title: true, durationMins: true } },
            screen: {
                include: { theatre: { select: { name: true, city: true } } }
            },
        }
    });

    if (!show) throw new ApiError(404, "Show not found");

    const [bookings, seatStats, revenueResult] = await Promise.all([
        prisma.booking.findMany({
            where:   { showId },
            include: {
                user:      { select: { name: true, email: true } },
                showSeats: { include: { seat: { select: { seatCode: true, type: true } } } }
            }
        }),

        // Seat occupancy breakdown by type
        prisma.show_seat.groupBy({
            by:    ["status"],
            where: { showId },
            _count: { status: true },
        }),

        // Total revenue for this show
        prisma.booking.aggregate({
            where: { showId, status: "CONFIRMED" },
            _sum:  { totalAmount: true },
        }),
    ]);

    const totalSeats   = show.screen.totalSeats;
    const bookedSeats  = seatStats.find(s => s.status === "BOOKED")?._count.status ?? 0;
    const occupancyRate = totalSeats > 0 ? ((bookedSeats / totalSeats) * 100).toFixed(1) : "0.0";

    return {
        show,
        totalSeats,
        bookedSeats,
        occupancyRate:  `${occupancyRate}%`,
        totalRevenue:   revenueResult._sum.totalAmount ?? 0,
        seatStats,
        bookings,
    };
}

// ─────────────────────────────────────────────────────────────
// 4. CANCEL SHOW — bulk refund + bulk email
// ─────────────────────────────────────────────────────────────
export async function cancelShow(showId) {
    const show = await prisma.show.findUnique({
        where:   { id: showId },
        include: {
            movie:  { select: { title: true } },
            screen: { include: { theatre: { select: { name: true } } } }
        }
    });

    if (!show)                         throw new ApiError(404, "Show not found");
    if (show.status === "CANCELLED")   throw new ApiError(400, "Show already cancelled");
    if (show.status === "COMPLETED")   throw new ApiError(400, "Cannot cancel a completed show");

    // Get all confirmed bookings for this show
    const bookings = await prisma.booking.findMany({
        where:   { showId, status: "CONFIRMED" },
        include: { user: { select: { name: true, email: true } } }
    });

    // Process refunds + DB updates
    await Promise.all(
        bookings.map(async (booking) => {
            // Initiate Razorpay refund
            try {
                const refund = await razorpay.payments.refund(
                    booking.razorpayPaymentId,
                    { amount: booking.totalAmount }
                );
                await prisma.booking.update({
                    where: { id: booking.id },
                    data:  { status: "CANCELLED", refundId: refund.id, cancelledAt: new Date() }
                });
            } catch (err) {
                console.error(`Refund failed for booking ${booking.id}:`, err);
            }
        })
    );

    // Release all show seats
    await prisma.show_seat.updateMany({
        where: { showId },
        data:  { status: "CANCELLED" }
    });

    // Update show status
    await prisma.show.update({
        where: { id: showId },
        data:  { status: "CANCELLED" }
    });

    // Bulk email — fire and forget
    bookings.forEach(booking => {
        sendShowCancelledEmail(
            booking.user.email,
            booking.user.name,
            show
        ).catch(console.error);
    });

    return {
        success:        true,
        refundsIssued:  bookings.length,
        message:        `Show cancelled. ${bookings.length} refunds initiated.`
    };
}
