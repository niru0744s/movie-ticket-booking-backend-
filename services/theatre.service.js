import prisma from "../config/prisma.js";

/**
 * Creates a new theatre.
 * @param {Object} theatreData 
 * @returns {Promise<Object>} Created theatre
 */
export const createTheatre = async (theatreData) => {
    const { name, city, address } = theatreData;

    if (!name || !city || !address) {
        throw new Error("Missing required fields: name, city, or address");
    }

    return await prisma.theatre.create({
        data: {
            name,
            city,
            address
        }
    });
};

/**
 * Lists active theatres with optional city filter.
 * @param {Object} filters 
 * @returns {Promise<Array>} List of theatres
 */
export const listTheatres = async (filters = {}) => {
    const { city } = filters;

    return await prisma.theatre.findMany({
        where: {
            isActive: true,
            city: city ? { equals: city, mode: "insensitive" } : undefined
        }
    });
};

/**
 * Retrieves details of a single active theatre including its screens.
 * @param {string} id 
 * @returns {Promise<Object>} Theatre object with screens
 */
export const getTheatreById = async (id) => {
    const theatre = await prisma.theatre.findFirst({
        where: {
            id,
            isActive: true
        },
        include: {
            screens: {
                select: {
                    id: true,
                    name: true,
                    totalSeats: true
                }
            }
        }
    });

    if (!theatre) {
        throw new Error("Theatre not found or has been deactivated");
    }

    return theatre;
};

/**
 * Updates a theatre's details.
 * @param {string} id 
 * @param {Object} updateData 
 * @returns {Promise<Object>} Updated theatre
 */
export const updateTheatre = async (id, updateData) => {
    const existing = await prisma.theatre.findUnique({ where: { id } });
    if (!existing) {
        throw new Error("Theatre not found");
    }

    const { name, city, address } = updateData;

    return await prisma.theatre.update({
        where: { id },
        data: {
            name: name !== undefined ? name : undefined,
            city: city !== undefined ? city : undefined,
            address: address !== undefined ? address : undefined
        }
    });
};

/**
 * Soft-deletes a theatre by setting isActive to false.
 * @param {string} id 
 * @returns {Promise<Object>} Updated theatre
 */
export const softDeleteTheatre = async (id) => {
    const existing = await prisma.theatre.findUnique({ where: { id } });
    if (!existing) {
        throw new Error("Theatre not found");
    }

    return await prisma.theatre.update({
        where: { id },
        data: { isActive: false }
    });
};
