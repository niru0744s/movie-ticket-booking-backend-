import { createClient } from "redis";

// Supports local Redis default or custom REDIS_URL from env
let redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

// Clean up if the user copied a command line string like "redis-cli -u redis://..."
redisUrl = redisUrl.trim();
if (redisUrl.startsWith("redis-cli -u ")) {
    redisUrl = redisUrl.substring("redis-cli -u ".length).trim();
}
// Remove surrounding quotes if they exist
redisUrl = redisUrl.replace(/^['"]|['"]$/g, "");

const redisClient = createClient({
    url: redisUrl
});

redisClient.on("error", (err) => console.error("[Redis] Client Error:", err));
redisClient.on("connect", () => console.log("[Redis] Connecting to Redis..."));
redisClient.on("ready", () => console.log("[Redis] Client ready."));

const connectRedis = async () => {
    try {
        if (!redisClient.isOpen) {
            await redisClient.connect();
            console.log("[Redis] Connected successfully.");
        }
    } catch (err) {
        console.error("[Redis] Connection failed:", err.message);
    }
    return redisClient;
};

export { redisClient, connectRedis };
