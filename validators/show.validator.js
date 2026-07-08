import { z } from "zod";

export const createShowSchema = z.object({
    movieId: z.string().uuid(),
    screenId: z.string().uuid(),
    showTime: z.string().datetime(),
    regularPrice: z.number().int().min(100), // min ₹1 (100 paise)
    premiumPrice: z.number().int().min(100),
    reclinerPrice: z.number().int().min(100)
});
