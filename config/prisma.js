import { PrismaClient } from "@prisma/client";

// Initialize Prisma Client with logging configuration
const prisma = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "info", "warn", "error"] : ["error"]
});

console.log("[Prisma] Client initialized.");

export default prisma;
