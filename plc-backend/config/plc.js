import nodes7 from "nodes7";
import env from "./env.js";
import { buildActiveNodes7VariablesMap } from "../services/sensorConfig.service.js";
import { PLC_VARIABLES, SIMULATION_SENSOR_META, SIMULATION_VARIABLES, variables } from "./plcVariables.js";

let plc = new nodes7();
let itemsConfigured = false;
let connectInProgress = null;
let disconnectInProgress = null;

export const getActivePlcVariables = () => {
    if (env.plc.tagSource === "legacy") {
        return { ...variables };
    }
    if (env.plc.tagSource === "both") {
        return { ...variables, ...buildActiveNodes7VariablesMap("sensors") };
    }
    return buildActiveNodes7VariablesMap(env.plc.tagSource);
};

const CONNECTION_STATES = {
    0: "DISCONNECTED",
    1: "CONNECTING",
    2: "TCP_CONNECTED",
    3: "ISO_CONNECTED",
    4: "CONNECTED"
};

export const getPLCClient = () => plc;

export const getPLCConnectionState = () => ({
    code: plc.isoConnectionState,
    label: CONNECTION_STATES[plc.isoConnectionState] || "UNKNOWN",
    connected: plc.isoConnectionState === 4 && !plc.resetPending
});

export const isPLCConnected = () => plc.isoConnectionState === 4 && !plc.resetPending;

/**
 * Cancels internal nodes7 timers so nodes7 never fires background reconnects
 * concurrently with PollingService's single-flight reconnect scheduler.
 */
const clearNodes7Timers = (client) => {
    if (!client) return;
    const timerFields = [
        "reconnectTimer",
        "rereadTimer",
        "connectTimeout",
        "PDUTimeout",
        "resetTimeout",
        "dropConnectionTimer"
    ];
    for (const field of timerFields) {
        if (client[field]) {
            clearTimeout(client[field]);
            client[field] = undefined;
        }
    }
};

/**
 * Prevents unhandled socket errors (ECONNRESET / ERR_STREAM_WRITE_AFTER_END)
 * during connection teardown or reset.
 */
const silenceClientSocket = (client) => {
    const sock = client?.isoclient;
    if (!sock) return;
    try {
        sock.removeAllListeners("error");
        sock.on("error", () => {});
    } catch {
        // Ignore teardown listener errors
    }
};

export const disconnectPLC = () => {
    if (disconnectInProgress) {
        return disconnectInProgress;
    }

    const oldClient = plc;
    itemsConfigured = false;
    // Rotate immediately to a fresh nodes7 client so no pending socket/reset state leaks
    plc = new nodes7();

    disconnectInProgress = new Promise((resolve) => {
        if (!oldClient) {
            return resolve();
        }

        clearNodes7Timers(oldClient);
        silenceClientSocket(oldClient);

        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            clearNodes7Timers(oldClient);
            try {
                if (oldClient.isoclient && !oldClient.isoclient.destroyed) {
                    oldClient.isoclient.destroy();
                }
            } catch {
                // Ignore socket destroy failure
            }
            resolve();
        };

        const safetyTimer = setTimeout(finish, 1500);
        if (safetyTimer.unref) safetyTimer.unref();

        try {
            oldClient.dropConnection(() => {
                clearTimeout(safetyTimer);
                finish();
            });
        } catch {
            clearTimeout(safetyTimer);
            finish();
        }
    }).finally(() => {
        disconnectInProgress = null;
    });

    return disconnectInProgress;
};

export const connectPLC = async () => {
    if (disconnectInProgress) {
        await disconnectInProgress;
    }

    if (isPLCConnected()) {
        return;
    }

    if (connectInProgress) {
        return connectInProgress;
    }

    connectInProgress = (async () => {
        if (plc.isoConnectionState !== 0 || plc.resetPending || plc.isoclient) {
            await disconnectPLC();
        }

        const client = plc;
        clearNodes7Timers(client);

        await new Promise((resolve, reject) => {
            let settled = false;
            const timeoutMs = env.plc.readTimeoutMs + 2000;

            const settleReject = (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(guardTimer);
                clearNodes7Timers(client);
                reject(err instanceof Error ? err : new Error(String(err)));
            };

            const guardTimer = setTimeout(() => {
                settleReject(new Error(`PLC connection timed out after ${timeoutMs} ms`));
            }, timeoutMs);

            try {
                client.initiateConnection(
                    {
                        host: env.plc.host,
                        port: env.plc.port,
                        rack: env.plc.rack,
                        slot: env.plc.slot,
                        timeout: env.plc.readTimeoutMs
                    },
                    (error) => {
                        clearTimeout(guardTimer);
                        clearNodes7Timers(client);
                        if (settled) {
                            return;
                        }
                        settled = true;

                        if (error) {
                            const msg =
                                typeof error === "string"
                                    ? error
                                    : error?.message || error?.code || "PLC connection failed";
                            return reject(error instanceof Error ? error : new Error(msg));
                        }

                        // Attach guarded error listener so async ECONNRESET / write-after-end
                        // cannot crash Node or trigger parallel nodes7 reconnect loops
                        if (client.isoclient) {
                            client.isoclient.on("error", (sockErr) => {
                                const code = sockErr?.code || sockErr?.message || "SOCKET_ERROR";
                                if (code === "ECONNRESET" || code === "ERR_STREAM_WRITE_AFTER_END") {
                                    client.isoConnectionState = 0;
                                    client.resetPending = true;
                                }
                            });
                        }

                        if (!itemsConfigured) {
                            const activeVars = getActivePlcVariables();
                            client.setTranslationCB((tag) => activeVars[tag]);
                            client.addItems(Object.keys(activeVars));
                            itemsConfigured = true;
                        }

                        console.log("PLC connected successfully");
                        resolve();
                    }
                );
            } catch (err) {
                settleReject(err);
            }
        });
    })();

    try {
        await connectInProgress;
    } finally {
        connectInProgress = null;
    }
};

export { PLC_VARIABLES, SIMULATION_SENSOR_META, SIMULATION_VARIABLES, variables };
export default getPLCClient;
