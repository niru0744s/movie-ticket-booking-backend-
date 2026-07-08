import { z } from "zod";

export const createMovieSchema = z.object({
    title: z.string().min(1).max(200),
    description: z.string().optional(),
    genre: z.array(z.string()).min(1),
    language: z.string().min(1),
    durationMins: z.number().int().min(1).max(600),
    rating: z.enum(["U", "UA", "A", "S"]).optional(),
    posterUrl: z.string().url().optional(),
    releaseDate: z.string().datetime()
});

export const updateMovieSchema = createMovieSchema.partial();
