import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { bearer } from "better-auth/plugins";
import prisma from "./prisma.js";
import { sendWelcomeEmail } from "../services/email.service.js";

export const auth = betterAuth({
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),
    plugins: [
        bearer()
    ],
    advanced: {
        disableCSRFCheck: true
    },
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: false
    },
    databaseHooks: {
        user: {
            create: {
                after: async (user) => {
                    // Fires after every new user is created
                    sendWelcomeEmail(user.name, user.email).catch(console.error);
                }
            }
        }
    },
    // Map custom schema fields to Better Auth user profile
    user: {
        additionalFields: {
            role: {
                type: "string",
                required: false,
                defaultValue: "user"
            },
            phone: {
                type: "string",
                required: false
            }
        }
    }
});
