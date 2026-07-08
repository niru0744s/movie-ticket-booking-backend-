import * as movieService from "../services/movie.service.js";

/**
 * Controller to create a new movie (Admin).
 */
export const createMovieController = async (req, res, next) => {
    try {
        const movie = await movieService.createMovie(req.body);
        return res.status(201).json({
            success: true,
            message: "Movie created successfully",
            movie
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to list active movies (Public).
 */
export const listMoviesController = async (req, res, next) => {
    try {
        const { genre, language } = req.query;
        const movies = await movieService.listMovies({ genre, language });
        return res.status(200).json({
            success: true,
            count: movies.length,
            movies
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Controller to get single movie details (Public).
 */
export const getMovieByIdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const movie = await movieService.getMovieById(id);
        return res.status(200).json({
            success: true,
            movie
        });
    } catch (err) {
        return res.status(404).json({ error: err.message });
    }
};

/**
 * Controller to update movie details (Admin).
 */
export const updateMovieController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const movie = await movieService.updateMovie(id, req.body);
        return res.status(200).json({
            success: true,
            message: "Movie updated successfully",
            movie
        });
    } catch (err) {
        return res.status(400).json({ error: err.message });
    }
};

/**
 * Controller to soft-delete a movie (Admin).
 */
export const softDeleteMovieController = async (req, res, next) => {
    try {
        const { id } = req.params;
        await movieService.softDeleteMovie(id);
        return res.status(200).json({
            success: true,
            message: "Movie soft-deleted successfully"
        });
    } catch (err) {
        return res.status(400).json({ error: err.message });
    }
};
