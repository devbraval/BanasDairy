import pg from "pg";
import env from "./env.js";

const { Pool, Client } = pg;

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

export const ensureDatabaseExists = async () => {
    const dbName = String(env.db.database || "").trim();
    if (!dbName || dbName.toLowerCase() === "postgres") {
        return;
    }

    const adminClient = new Client({
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        database: "postgres",
        connectionTimeoutMillis: 5000
    });

    try {
        await adminClient.connect();
        const check = await adminClient.query(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            [dbName]
        );
        if (check.rowCount === 0) {
            const safeIdent = `"${dbName.replace(/"/g, '""')}"`;
            await adminClient.query(`CREATE DATABASE ${safeIdent}`);
            console.log(`Created PostgreSQL database "${dbName}" automatically`);
        }
    } catch (error) {
        console.warn(`Could not auto-verify/create database "${dbName}":`, error.message);
    } finally {
        await adminClient.end().catch(() => {});
    }
};

export const connectDB = async () => {
    await ensureDatabaseExists();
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
