import prisma from "../config/prisma.js";

/**
 * Creates a new movie in the database.
 * @param {Object} movieData 
 * @returns {Promise<Object>} Created movie
 */
export const createMovie = async (movieData) => {
    const { title, description, genre, language, durationMins, rating, posterUrl, releaseDate } = movieData;
    
    if (!title || !language || !durationMins || !releaseDate) {
        throw new Error("Missing required fields: title, language, durationMins, or releaseDate");
    }

    return await prisma.movie.create({
        data: {
            title,
            description,
            genre: genre || [],
            language,
            durationMins: parseInt(durationMins, 10),
            rating,
            posterUrl,
            releaseDate: new Date(releaseDate)
        }
    });
};

/**
 * Retrieves all active movies with optional filtering by genre/language.
 * @param {Object} filters 
 * @returns {Promise<Array>} List of movies
 */
export const listMovies = async (filters = {}) => {
    const { genre, language } = filters;

    return await prisma.movie.findMany({
        where: {
            isActive: true,
            language: language || undefined,
            genre: genre ? { has: genre } : undefined
        },
        orderBy: {
            releaseDate: "desc"
        }
    });
};

/**
 * Retrieves details of a single active movie.
 * @param {string} id 
 * @returns {Promise<Object>} Movie object
 */
export const getMovieById = async (id) => {
    const movie = await prisma.movie.findUnique({
        where: { id }
    });

    if (!movie || !movie.isActive) {
        throw new Error("Movie not found or has been removed");
    }

    return movie;
};

/**
 * Updates a movie's metadata.
 * @param {string} id 
 * @param {Object} updateData 
 * @returns {Promise<Object>} Updated movie
 */
export const updateMovie = async (id, updateData) => {
    // Check if movie exists first
    const existing = await prisma.movie.findUnique({ where: { id } });
    if (!existing) {
        throw new Error("Movie not found");
    }

    const { title, description, genre, language, durationMins, rating, posterUrl, releaseDate } = updateData;

    return await prisma.movie.update({
        where: { id },
        data: {
            title: title !== undefined ? title : undefined,
            description: description !== undefined ? description : undefined,
            genre: genre !== undefined ? genre : undefined,
            language: language !== undefined ? language : undefined,
            durationMins: durationMins !== undefined ? parseInt(durationMins, 10) : undefined,
            rating: rating !== undefined ? rating : undefined,
            posterUrl: posterUrl !== undefined ? posterUrl : undefined,
            releaseDate: releaseDate !== undefined ? new Date(releaseDate) : undefined
        }
    });
};

/**
 * Soft-deletes a movie by setting isActive to false.
 * @param {string} id 
 * @returns {Promise<Object>} Deleted movie
 */
export const softDeleteMovie = async (id) => {
    const existing = await prisma.movie.findUnique({ where: { id } });
    if (!existing) {
        throw new Error("Movie not found");
    }

    return await prisma.movie.update({
        where: { id },
        data: { isActive: false }
    });
};
