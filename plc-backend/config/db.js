import pg from "pg";
import env from "./env.js";

const { Pool } = pg;

const pool = new Pool({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
});

pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL pool error:", err.message);
});

export const connectDB = async () => {
    await pool.query("SELECT 1");
    console.log("PostgreSQL connected successfully");
};

export const checkDBHealth = async () => {
    try {
        await pool.query("SELECT 1");
        return { connected: true, error: null };
    } catch (error) {
        return { connected: false, error: error.message };
    }
};

export const closeDB = async () => {
    await pool.end();
};

export default pool;
