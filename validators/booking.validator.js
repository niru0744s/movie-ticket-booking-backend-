import { z } from "zod";

export const holdSeatsSchema = z.object({
    showId: z.string().uuid(),
    seatIds: z.array(z.string().uuid()).min(1).max(6)
});

export const createBookingSchema = z.object({
    showId: z.string().uuid(),
    seatIds: z.array(z.string().uuid()).min(1).max(6)
});
