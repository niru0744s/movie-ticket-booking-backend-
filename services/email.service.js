import { resend } from "../config/resend.js";

const FROM = process.env.EMAIL_FROM || "Movie Tickets <noreply@interview-ai.fun>";

// ─────────────────────────────────────────────────────────────
// HELPER — format paise to INR string
// ─────────────────────────────────────────────────────────────
const toINR = (paise) =>
  `₹${(paise / 100).toFixed(2)}`;

// ─────────────────────────────────────────────────────────────
// HELPER — format date readable
// ─────────────────────────────────────────────────────────────
const formatDate = (date) =>
  new Date(date).toLocaleString("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

// ─────────────────────────────────────────────────────────────
// 1. BOOKING CONFIRMATION EMAIL
// Triggered: payment.captured webhook → confirmBooking()
// ─────────────────────────────────────────────────────────────
export async function sendBookingConfirmationEmail(booking) {
  const { user, show, showSeats } = booking;

  const seatList = showSeats
    .map(ss => `${ss.seat.seatCode} (${ss.seat.type})`)
    .join(", ");

  const { error } = await resend.emails.send({
    from:    FROM,
    to:      user.email,
    subject: `Booking Confirmed — ${show.movie.title} | ${booking.id}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
        <h2 style="color:#1A56DB;">🎬 Booking Confirmed!</h2>
        <p>Hi ${user.name}, your booking is confirmed.</p>

        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr style="background:#E8F0FB;">
            <td style="padding:8px;font-weight:bold;">Movie</td>
            <td style="padding:8px;">${show.movie.title}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Date & Time</td>
            <td style="padding:8px;">${formatDate(show.showTime)}</td>
          </tr>
          <tr style="background:#E8F0FB;">
            <td style="padding:8px;font-weight:bold;">Theatre</td>
            <td style="padding:8px;">${show.screen.theatre.name}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Screen</td>
            <td style="padding:8px;">${show.screen.name}</td>
          </tr>
          <tr style="background:#E8F0FB;">
            <td style="padding:8px;font-weight:bold;">Seats</td>
            <td style="padding:8px;">${seatList}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Amount Paid</td>
            <td style="padding:8px;color:#1A56DB;font-weight:bold;">
              ${toINR(booking.totalAmount)}
            </td>
          </tr>
          <tr style="background:#E8F0FB;">
            <td style="padding:8px;font-weight:bold;">Booking ID</td>
            <td style="padding:8px;font-family:monospace;">${booking.id}</td>
          </tr>
        </table>

        <p style="color:#555;">
          Please arrive 15 minutes before the show.
          Cancellation is allowed up to 2 hours before show time.
        </p>
        <p style="color:#888;font-size:12px;">
          Movie Ticket Reservation System
        </p>
      </div>
    `,
  });

  if (error) console.error("Confirmation email failed:", error);
}


// ─────────────────────────────────────────────────────────────
// 2. BOOKING CANCELLATION EMAIL
// Triggered: cancelBooking() in payment.service.js
// ─────────────────────────────────────────────────────────────
export async function sendCancellationEmail(booking, refund) {
  const { user, show } = booking;

  const { error } = await resend.emails.send({
    from:    FROM,
    to:      user.email,
    subject: `Booking Cancelled — ${show.movie.title} | Refund Initiated`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
        <h2 style="color:#E53E3E;">Booking Cancelled</h2>
        <p>Hi ${user.name}, your booking has been cancelled.</p>

        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr style="background:#FFF3E0;">
            <td style="padding:8px;font-weight:bold;">Movie</td>
            <td style="padding:8px;">${show.movie.title}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Show Time</td>
            <td style="padding:8px;">${formatDate(show.showTime)}</td>
          </tr>
          <tr style="background:#FFF3E0;">
            <td style="padding:8px;font-weight:bold;">Booking ID</td>
            <td style="padding:8px;font-family:monospace;">${booking.id}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Refund Amount</td>
            <td style="padding:8px;color:#E53E3E;font-weight:bold;">
              ${toINR(booking.totalAmount)}
            </td>
          </tr>
          <tr style="background:#FFF3E0;">
            <td style="padding:8px;font-weight:bold;">Refund ID</td>
            <td style="padding:8px;font-family:monospace;">${refund.id}</td>
          </tr>
        </table>

        <p style="color:#555;">
          Refund will be credited to your original payment method
          within <strong>5–7 business days</strong>.
        </p>
        <p style="color:#888;font-size:12px;">
          Movie Ticket Reservation System
        </p>
      </div>
    `,
  });

  if (error) console.error("Cancellation email failed:", error);
}


// ─────────────────────────────────────────────────────────────
// 3. SHOW CANCELLATION EMAIL (bulk — sent to all booked users)
// Triggered: admin cancels a show
// ─────────────────────────────────────────────────────────────
export async function sendShowCancelledEmail(userEmail, userName, show) {

  const { error } = await resend.emails.send({
    from:    FROM,
    to:      userEmail,
    subject: `Show Cancelled — ${show.movie.title} on ${formatDate(show.showTime)}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
        <h2 style="color:#E53E3E;">Show Cancelled</h2>
        <p>Hi ${userName}, unfortunately the following show has been cancelled.</p>

        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr style="background:#FFEBEE;">
            <td style="padding:8px;font-weight:bold;">Movie</td>
            <td style="padding:8px;">${show.movie.title}</td>
          </tr>
          <tr>
            <td style="padding:8px;font-weight:bold;">Date & Time</td>
            <td style="padding:8px;">${formatDate(show.showTime)}</td>
          </tr>
          <tr style="background:#FFEBEE;">
            <td style="padding:8px;font-weight:bold;">Theatre</td>
            <td style="padding:8px;">${show.screen.theatre.name}</td>
          </tr>
        </table>

        <p style="color:#555;">
          A <strong>full refund</strong> has been initiated and will be
          credited within 5–7 business days.
        </p>
        <p style="color:#555;">
          We apologise for the inconvenience.
        </p>
        <p style="color:#888;font-size:12px;">
          Movie Ticket Reservation System
        </p>
      </div>
    `,
  });

  if (error) console.error("Show cancellation email failed:", error);
}


// ─────────────────────────────────────────────────────────────
// 4. WELCOME EMAIL
// Triggered: user registration (Better Auth sign-up hook)
// ─────────────────────────────────────────────────────────────
export async function sendWelcomeEmail(userName, userEmail) {

  const { error } = await resend.emails.send({
    from:    FROM,
    to:      userEmail,
    subject: "Welcome to Movie Ticket Reservation System",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
        <h2 style="color:#1A56DB;">🎬 Welcome, ${userName}!</h2>
        <p>Your account has been created successfully.</p>
        <p>You can now browse movies, book seats, and manage your tickets.</p>
        <p style="color:#888;font-size:12px;">
          Movie Ticket Reservation System
        </p>
      </div>
    `,
  });

  if (error) console.error("Welcome email failed:", error);
}
