import prisma from "../config/prisma.js";

/**
 * Creates a new screen under a theatre and auto-generates the static seats.
 * @param {string} theatreId 
 * @param {Object} data Screen config containing name and rows
 * @returns {Promise<Object>} Created screen
 */
export const createScreen = async (theatreId, data) => {
    const { name, rows } = data;

    if (!name || !rows || !Array.isArray(rows) || rows.length === 0) {
        throw new Error("Missing required fields: name or rows (must be a non-empty array)");
    }

    // 1. Validate theatre exists
    const theatre = await prisma.theatre.findUnique({
        where: { id: theatreId }
    });
    if (!theatre || !theatre.isActive) {
        throw new Error("Theatre not found or has been deactivated");
    }

    // 2. Calculate total seats from layout configuration
    const totalSeats = rows.reduce((sum, rowConfig) => {
        const seatsCount = parseInt(rowConfig.seats, 10);
        if (isNaN(seatsCount) || seatsCount <= 0) {
            throw new Error(`Invalid seat count in row ${rowConfig.row}`);
        }
        return sum + seatsCount;
    }, 0);

    // 3. Create screen and populate seats inside a database transaction
    return await prisma.$transaction(async (tx) => {
        // Create Screen record
        const screen = await tx.screen.create({
            data: {
                theatreId,
                name,
                totalSeats
            }
        });

        // Expand layout into individual seat records
        const seatData = [];
        for (const rowConfig of rows) {
            const rowLetter = rowConfig.row.trim().toUpperCase();
            const seatsCount = parseInt(rowConfig.seats, 10);
            const seatType = rowConfig.type.trim().toUpperCase(); // REGULAR | PREMIUM | RECLINER

            for (let i = 1; i <= seatsCount; i++) {
                seatData.push({
                    screenId: screen.id,
                    seatCode: `${rowLetter}${i}`,
                    row: rowLetter,
                    number: i,
                    type: seatType
                });
            }
        }

        // Bulk insert all seats
        await tx.seat.createMany({ data: seatData });

        return screen;
    });
};

/**
 * Lists all screens associated with a theatre.
 * @param {string} theatreId 
 * @returns {Promise<Array>} Screens list
 */
export const listScreens = async (theatreId) => {
    // Validate theatre exists first
    const theatre = await prisma.theatre.findUnique({ where: { id: theatreId } });
    if (!theatre || !theatre.isActive) {
        throw new Error("Theatre not found or has been deactivated");
    }

    return await prisma.screen.findMany({
        where: { theatreId }
    });
};
