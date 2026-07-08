import crypto from "crypto";
import { razorpay } from "../config/razorpay.js";
import prisma from "../config/prisma.js";
import { redisClient } from "../config/redis.js";
import { ApiError } from "../utils/ApiError.js";
import {
    sendBookingConfirmationEmail,
    sendCancellationEmail
} from "./email.service.js";

// ─────────────────────────────────────────────────────────────
// 1. VERIFY PAYMENT (called by client after checkout)
// ─────────────────────────────────────────────────────────────
export async function verifyPayment({ razorpayOrderId,
                                      razorpayPaymentId,
                                      razorpaySignature,
                                      bookingId }) {
  // Step 1 — Verify signature
  const body      = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected  = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest("hex");

  if (expected !== razorpaySignature) {
    throw new ApiError(400, "Invalid payment signature");
  }

  // Step 2 — Confirm booking (shared logic with webhook)
  await confirmBooking(bookingId, razorpayPaymentId);

  return { success: true, message: "Payment verified and booking confirmed" };
}


// ─────────────────────────────────────────────────────────────
// 2. WEBHOOK HANDLER (called by Razorpay server)
// ─────────────────────────────────────────────────────────────
export async function handleWebhook(rawBody, signature) {

  // Step 1 — Verify webhook signature
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  if (expected !== signature) {
    throw new ApiError(400, "Invalid webhook signature");
  }

  const event   = JSON.parse(rawBody);
  const payment = event.payload.payment.entity;

  // Step 2 — Route by event type
  if (event.event === "payment.captured") {
    // Find booking by razorpayOrderId
    const booking = await prisma.booking.findFirst({
      where: { razorpayOrderId: payment.order_id }
    });

    if (!booking) throw new ApiError(404, "Booking not found");

    // Idempotency check — already confirmed?
    if (booking.status === "CONFIRMED") return { success: true };

    await confirmBooking(booking.id, payment.id);
  }

  if (event.event === "payment.failed") {
    await failBooking(payment.order_id);
  }

  return { success: true };
}


// ─────────────────────────────────────────────────────────────
// 3. CONFIRM BOOKING — shared by verifyPayment + webhook
// ─────────────────────────────────────────────────────────────
async function confirmBooking(bookingId, razorpayPaymentId) {

  // Idempotency — check if already confirmed
  const existing = await prisma.booking.findFirst({
    where: { razorpayPaymentId }
  });
  if (existing) return;  // webhook fired twice — exit safely

  // Fetch booking with its seats
  const booking = await prisma.booking.findUnique({
    where:   { id: bookingId },
    include: {
      user:      true,
      show: {
        include: {
          movie:  true,
          screen: { include: { theatre: true } }
        }
      },
      showSeats: { include: { seat: true } }
    }
  });

  if (!booking) throw new ApiError(404, "Booking not found");

  // PostgreSQL transaction — all or nothing
  await prisma.$transaction(async (tx) => {

    // Verify all seats are still HELD
    for (const showSeat of booking.showSeats) {
      const seat = await tx.show_seat.findUnique({
        where: { id: showSeat.id }
      });
      if (seat.status !== "HELD") {
        throw new ApiError(409, "Seat state changed — cannot confirm");
      }
    }

    // Update all show_seat → BOOKED
    await tx.show_seat.updateMany({
      where: { bookingId },
      data:  { status: "BOOKED" }
    });

    // Update booking → CONFIRMED
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status:            "CONFIRMED",
        razorpayPaymentId,
        confirmedAt:       new Date(),
      }
    });
  });

  // Delete Redis hold keys (fire and forget)
  booking.showSeats.forEach(ss => {
    redisClient.del(`seat:${booking.showId}:${ss.seatId}`).catch(console.error);
  });

  // Send confirmation email (fire and forget)
  sendBookingConfirmationEmail(booking).catch(console.error);
}


// ─────────────────────────────────────────────────────────────
// 4. FAIL BOOKING — payment.failed webhook
// ─────────────────────────────────────────────────────────────
async function failBooking(razorpayOrderId) {

  const booking = await prisma.booking.findFirst({
    where:   { razorpayOrderId },
    include: { showSeats: true }
  });

  if (!booking || booking.status !== "PENDING") return;

  await prisma.$transaction(async (tx) => {

    // Release all seats → AVAILABLE
    await tx.show_seat.updateMany({
      where: { bookingId: booking.id },
      data:  { status: "AVAILABLE", bookingId: null }
    });

    // Update booking → FAILED
    await tx.booking.update({
      where: { id: booking.id },
      data:  { status: "FAILED" }
    });
  });

  // Delete Redis hold keys
  booking.showSeats.forEach(ss => {
    redisClient.del(`seat:${booking.showId}:${ss.seatId}`).catch(console.error);
  });
}

// ─────────────────────────────────────────────────────────────
// 5. CANCEL BOOKING & REFUND
// ─────────────────────────────────────────────────────────────
export async function cancelBooking(bookingId, userId) {

  // Step 1 — Fetch booking
  const booking = await prisma.booking.findUnique({
    where:   { id: bookingId },
    include: {
        show: true,
        showSeats: true,
        user: { select: { email: true, name: true } }
    }
  });

  if (!booking)              throw new ApiError(404, "Booking not found");
  if (booking.userId !== userId) throw new ApiError(403, "Forbidden");
  if (booking.status !== "CONFIRMED") {
    throw new ApiError(400, "Only confirmed bookings can be cancelled");
  }

  // Step 2 — Check cancellation window (2 hours before show)
  const hoursUntilShow = (new Date(booking.show.showTime) - new Date()) / 36e5;
  if (hoursUntilShow < 2) {
    throw new ApiError(400, "Cannot cancel within 2 hours of show time");
  }

  // Step 3 — Initiate Razorpay refund
  const refund = await razorpay.payments.refund(
    booking.razorpayPaymentId,
    { amount: booking.totalAmount }   // full refund in paise
  );

  // Step 4 — PostgreSQL transaction
  await prisma.$transaction(async (tx) => {

    // Release seats → AVAILABLE
    await tx.show_seat.updateMany({
      where: { bookingId },
      data:  { status: "AVAILABLE", bookingId: null }
    });

    // Update booking → CANCELLED
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status:      "CANCELLED",
        refundId:    refund.id,
        cancelledAt: new Date(),
      }
    });
  });

  // Step 5 — Send cancellation email (fire and forget)
  sendCancellationEmail(booking, refund).catch(console.error);

  return { success: true, refundId: refund.id };
}
