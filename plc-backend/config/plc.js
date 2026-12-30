import nodes7 from "nodes7";
import env from "./env.js";
import { CSV_NODES7_VARIABLES } from "./csvTagLoader.js";
import { PLC_VARIABLES, variables } from "./plcVariables.js";

const plc = new nodes7();
let itemsConfigured = false;
let connectInProgress = null;

export const getActivePlcVariables = () => {
    if (env.plc.tagSource === "legacy") {
        return { ...variables };
    }
    if (env.plc.tagSource === "both") {
        return { ...variables, ...CSV_NODES7_VARIABLES };
    }
    return { ...CSV_NODES7_VARIABLES };
};

const CONNECTION_STATES = {
    0: "DISCONNECTED",
    1: "CONNECTING",
    2: "TCP_CONNECTED",
    3: "ISO_CONNECTED",
    4: "CONNECTED"
};

export const getPLCConnectionState = () => ({
    code: plc.isoConnectionState,
    label: CONNECTION_STATES[plc.isoConnectionState] || "UNKNOWN",
    connected: plc.isoConnectionState === 4
});

export const isPLCConnected = () => plc.isoConnectionState === 4;

export const disconnectPLC = () => {
    return new Promise((resolve) => {
        try {
            plc.dropConnection(() => {
                resolve();
            });
        } catch {
            resolve();
        }
    });
};

export const connectPLC = async () => {
    if (isPLCConnected()) {
        return;
    }

    if (connectInProgress) {
        return connectInProgress;
    }

    connectInProgress = (async () => {
        // Ensure any half-open socket or stuck handshake state is cleaned up first.
        if (plc.isoConnectionState !== 0) {
            await disconnectPLC();
        }

        await new Promise((resolve, reject) => {
            let settled = false;
            const timeoutMs = env.plc.readTimeoutMs + 3000;

            const guardTimer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    disconnectPLC().catch(() => {});
                    reject(new Error(`PLC connection timed out after ${timeoutMs} ms`));
                }
            }, timeoutMs);

            plc.initiateConnection(
                {
                    host: env.plc.host,
                    port: env.plc.port,
                    rack: env.plc.rack,
                    slot: env.plc.slot,
                    timeout: env.plc.readTimeoutMs
                },
                (error) => {
                    clearTimeout(guardTimer);
                    if (settled) {
                        return;
                    }
                    settled = true;

                    if (error) {
                        return reject(error instanceof Error ? error : new Error(String(error)));
                    }

                    if (!itemsConfigured) {
                        const activeVars = getActivePlcVariables();
                        plc.setTranslationCB((tag) => activeVars[tag]);
                        plc.addItems(Object.keys(activeVars));
                        itemsConfigured = true;
                    }

                    console.log("PLC connected successfully");
                    resolve();
                }
            );
        });
    })();

    try {
        await connectInProgress;
    } finally {
        connectInProgress = null;
    }
};

export { PLC_VARIABLES, variables };
export default plc;
