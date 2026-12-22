import "dotenv/config";
import mongoose from "mongoose";
import app from "./src/app.js";
import connectDB from "./src/config/db.js";

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    try {
        await connectDB();

        const server = app.listen(PORT, () => {
            console.log(`Server listening on port ${PORT}`);
        });

        const shutdown = (signal) => {
            console.log(`\nReceived ${signal}. Closing HTTP server and MongoDB connection...`);
            server.close(async () => {
                try {
                    await mongoose.connection.close();
                    console.log("Clean shutdown complete.");
                    process.exit(0);
                } catch (err) {
                    console.error("Error closing MongoDB:", err.message);
                    process.exit(1);
                }
            });
        };

        process.on("SIGINT", () => shutdown("SIGINT"));
        process.on("SIGTERM", () => shutdown("SIGTERM"));
    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
};

startServer();

