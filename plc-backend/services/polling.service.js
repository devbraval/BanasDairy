import env from "../config/env.js";
import { checkDBHealth } from "../config/db.js";
import { getActivePlcVariables } from "../config/plc.js";
import { getDbMappedVariables } from "../config/plcVariables.js";
import {
    connectPLC,
    disconnectPLC,
    getPLCConnectionState,
    isPLCConnected,
    readPLCData,
    validateDynamicTagReadings,
    validatePLCData,
    validateSimulationData
} from "./plc.service.js";
import {
    getSensorScaleOverrides,
    insertDynamicTagReadings,
    insertPlcEvent,
    insertReading,
    insertSensorReading
} from "./readingStorage.service.js";
import {
    getActivePollingTags,
    getTagCatalogForMode,
    loadTagCatalog
} from "./sensorConfig.service.js";
import {
    emitPLCData,
    emitPLCError,
    emitPLCEvent,
    emitPLCStatus,
    emitPLCStored,
    emitSyncEvent,
    getConnectedClientsCount
} from "./socket.service.js";

class PollingService {
    constructor() {
        this.running = false;
        this.shuttingDown = false;
        this.isPolling = false;
        this.isLogging = false;
        this.isReconnecting = false;
        this.isDisconnecting = false;

        this.pollTimer = null;
        this.dbLogTimer = null;
        this.reconnectTimer = null;
        this.activePollPromise = null;
        this.activeLogPromise = null;

        this.sequenceCounter = 0;
        this.latestReading = null;
        this.latestSensorSnapshot = null;
        this.lastPersistedSequence = null;
        this.lastPersistedData = null;
        this.lastMotorStatus = null;
        this.scaleOverrides = {};
        this.lastRawValues = null;
        this.testTelemetry = null;
        this.testTelemetryExpiresAt = 0;

        this.plcState = {
            lastConnectedAt: null,
            lastDisconnectedAt: null,
            lastReadAt: null,
            lastError: null,
            reconnectAttempts: 0,
            tagSource: env.plc.tagSource
        };

        this.dbState = {
            connected: true,
            lastInsertAt: null,
            lastInsertId: null,
            lastSensorInsertAt: null,
            lastSensorInsertId: null,
            lastError: null,
            totalInserted: 0,
            totalSensorInserted: 0
        };

        this.stats = {
            startedAt: null,
            totalPolls: 0,
            validPolls: 0,
            invalidPolls: 0,
            readErrors: 0,
            skippedOverlaps: 0,
            skippedDbOverlaps: 0,
            duplicateSkips: 0,
            staleSkips: 0,
            unchangedSkips: 0
        };
    }

    isReadingStale(reading = this.latestReading) {
        if (!reading) {
            return true;
        }
        if (reading.data?.testOverlay) {
            return Date.now() > this.testTelemetryExpiresAt;
        }
        return Date.now() - reading.timestampMs > env.plc.staleThresholdMs;
    }

    hasActiveTestTelemetry() {
        return Boolean(this.testTelemetry && Date.now() <= this.testTelemetryExpiresAt);
    }

    setTestTelemetry(payload, ttlMs = 5000) {
        const now = new Date();
        this.sequenceCounter += 1;
        const safeTtl = Number.isFinite(Number(ttlMs)) && Number(ttlMs) > 500 ? Number(ttlMs) : 5000;
        this.testTelemetryExpiresAt = now.getTime() + safeTtl;

        const data = {
            Temperature: Number(payload.Temperature),
            Pressure: Number(payload.Pressure),
            MotorStatus: Boolean(payload.MotorStatus),
            ...(payload.throughput != null ? { throughput: Number(payload.throughput) } : {}),
            ...(payload.production ? { production: payload.production } : {}),
            ...(payload.utilities ? { utilities: payload.utilities } : {}),
            ...(payload.totals ? { totals: payload.totals } : {}),
            ...(payload.cost ? { cost: payload.cost } : {}),
            ...(payload.loops ? { loops: payload.loops } : {}),
            ...(payload.quality ? { quality: payload.quality } : {}),
            ...(payload.power ? { power: payload.power } : {}),
            ...(payload.machineHealth ? { machineHealth: payload.machineHealth } : {}),
            simulated: true,
            testOverlay: true
        };
        this.testTelemetry = data;

        const reading = {
            sequence: this.sequenceCounter,
            data,
            timestamp: now,
            timestampMs: now.getTime()
        };
        this.latestReading = reading;
        this.plcState.lastReadAt = now.toISOString();
        this.plcState.lastError = null;

        if (typeof data.MotorStatus === "boolean" && data.MotorStatus !== this.lastMotorStatus) {
            const prev = this.lastMotorStatus;
            this.lastMotorStatus = data.MotorStatus;
            if (prev !== null) {
                this.recordEvent(
                    data.MotorStatus ? "MOTOR_STARTED" : "MOTOR_STOPPED",
                    data.MotorStatus ? "info" : "warn",
                    `Test telemetry MotorStatus changed to ${data.MotorStatus ? "RUNNING" : "STOPPED"}`,
                    { Temperature: data.Temperature, Pressure: data.Pressure, MotorStatus: data.MotorStatus }
                );
            }
        }

        emitPLCData({
            ...data,
            sequence: reading.sequence,
            timestamp: now.toISOString(),
            ageMs: 0,
            isStale: false
        });

        return this.getLiveSnapshot();
    }

    clearTestTelemetry() {
        this.testTelemetry = null;
        this.testTelemetryExpiresAt = 0;
        if (this.latestReading?.data?.simulated) {
            this.latestReading = null;
        }
    }

    hasDataChanged(nextData) {
        if (!this.lastPersistedData) {
            return true;
        }
        return getDbMappedVariables().some(
            ({ tag }) => nextData[tag] !== this.lastPersistedData[tag]
        );
    }

    async recordEvent(eventType, severity, message, details = null) {
        try {
            const ev = await insertPlcEvent({ eventType, severity, message, details });
            emitPLCEvent(ev);
        } catch {
            // Non-blocking audit event
        }
    }

    async attemptConnect() {
        if (this.shuttingDown || this.isReconnecting || this.isDisconnecting || isPLCConnected()) {
            return;
        }

        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        this.isReconnecting = true;
        this.plcState.reconnectAttempts += 1;
        emitPLCStatus(this.getStatusSnapshot());

        try {
            await connectPLC();
            this.plcState.lastConnectedAt = new Date().toISOString();
            this.plcState.lastError = null;
            this.plcState.reconnectAttempts = 0;
            emitPLCStatus(this.getStatusSnapshot());
            this.recordEvent("PLC_CONNECTED", "info", `Connected to Siemens PLC (${env.plc.host}:${env.plc.port})`);
        } catch (error) {
            this.plcState.lastError = error.message;
            console.error(`PLC connection attempt failed: ${error.message}`);
            emitPLCStatus(this.getStatusSnapshot());
            this.scheduleReconnect();
        } finally {
            this.isReconnecting = false;
        }
    }

    scheduleReconnect() {
        if (this.shuttingDown || !this.running || this.reconnectTimer || this.isReconnecting) {
            return;
        }

        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.attemptConnect().catch((err) => {
                console.error("Reconnect error:", err.message);
            });
        }, env.plc.reconnectIntervalMs);
    }

    async handlePLCDisconnect(reason) {
        if (this.isDisconnecting || this.shuttingDown) {
            return;
        }
        this.isDisconnecting = true;
        try {
            this.plcState.lastDisconnectedAt = new Date().toISOString();
            this.plcState.lastError = reason;
            await disconnectPLC();
            emitPLCStatus(this.getStatusSnapshot());
            this.recordEvent("PLC_DISCONNECTED", "crit", `PLC disconnected: ${reason}`);
            this.scheduleReconnect();
        } finally {
            this.isDisconnecting = false;
        }
    }

    async persistReading(reading) {
        if (this.shuttingDown || !reading) {
            return;
        }
        if (this.isLogging) {
            this.stats.skippedDbOverlaps += 1;
            return;
        }
        if (!(reading.data?.simulated || isPLCConnected()) || this.isReadingStale(reading)) {
            this.stats.staleSkips += 1;
            return;
        }
        if (reading.sequence === this.lastPersistedSequence) {
            this.stats.duplicateSkips += 1;
            return;
        }
        if (env.db.logOnChangeOnly && !reading.sensorSnapshot && !this.hasDataChanged(reading.data)) {
            this.stats.unchangedSkips += 1;
            return;
        }

        this.isLogging = true;
        this.activeLogPromise = (async () => {
            try {
                let inserted = null;
                if (reading.sensorSnapshot) {
                    if (reading.sensorSnapshot.readings) {
                        await insertDynamicTagReadings(
                            reading.sensorSnapshot.readings,
                            reading.timestamp,
                            env.plc.tagSource
                        );
                    }
                    const sensorRow = await insertSensorReading(
                        reading.sensorSnapshot,
                        reading.timestamp
                    );
                    this.dbState.lastSensorInsertAt = sensorRow.recorded_at
                        ? new Date(sensorRow.recorded_at).toISOString()
                        : new Date().toISOString();
                    this.dbState.lastSensorInsertId = sensorRow.id;
                    this.dbState.totalSensorInserted += 1;
                }

                if (
                    typeof reading.data?.Temperature === "number" &&
                    typeof reading.data?.Pressure === "number" &&
                    typeof reading.data?.MotorStatus === "boolean"
                ) {
                    inserted = await insertReading(reading);
                    this.lastPersistedData = { ...reading.data };
                    this.dbState.lastInsertAt = inserted.recorded_at
                        ? new Date(inserted.recorded_at).toISOString()
                        : new Date().toISOString();
                    this.dbState.lastInsertId = inserted.id;
                    this.dbState.totalInserted += 1;
                }

                this.lastPersistedSequence = reading.sequence;
                this.dbState.connected = true;
                this.dbState.lastError = null;

                emitPLCStored(
                    inserted || {
                        id: this.dbState.lastSensorInsertId,
                        recorded_at: reading.timestamp
                    }
                );
            } catch (error) {
                this.dbState.connected = false;
                this.dbState.lastError = error.message;
                console.error("Failed to store PLC reading:", error.message);
                emitPLCError({
                    source: "database",
                    message: error.message,
                    timestamp: new Date().toISOString()
                });
            } finally {
                this.isLogging = false;
                this.activeLogPromise = null;
            }
        })();

        await this.activeLogPromise;
    }

    async fetchMockSensorExtras() {
        if (!env.plc.mockStateUrl) {
            return null;
        }
        try {
            const res = await fetch(env.plc.mockStateUrl, {
                signal: AbortSignal.timeout(500)
            });
            if (!res.ok) return null;
            const json = await res.json();
            return json?.externalFeedActive && json?.extras ? json.extras : null;
        } catch {
            return null;
        }
    }

    async pollOnce() {
        if (this.shuttingDown || !this.running) {
            return;
        }
        if (this.hasActiveTestTelemetry()) {
            return;
        }
        if (this.isPolling) {
            this.stats.skippedOverlaps += 1;
            return;
        }
        if (!isPLCConnected()) {
            this.scheduleReconnect();
            return;
        }

        this.isPolling = true;
        this.stats.totalPolls += 1;

        this.activePollPromise = (async () => {
            try {
                const rawValues = await readPLCData();
                let validation = null;
                let sensorCheck = null;
                let activeTags = [];

                if (env.plc.tagSource === "legacy") {
                    validation = validatePLCData(rawValues);
                } else if (env.plc.tagSource === "both") {
                    validation = validatePLCData(rawValues);
                    activeTags = getActivePollingTags("sensors");
                    sensorCheck = validateDynamicTagReadings(
                        rawValues,
                        this.scaleOverrides,
                        "sensors",
                        activeTags
                    );
                    if (!validation.valid && sensorCheck.valid) {
                        validation = {
                            valid: true,
                            data: sensorCheck.derivedLegacy || {},
                            errors: []
                        };
                    }
                } else {
                    activeTags = getActivePollingTags(env.plc.tagSource);
                    sensorCheck = validateDynamicTagReadings(
                        rawValues,
                        this.scaleOverrides,
                        env.plc.tagSource,
                        activeTags
                    );
                    const simData =
                        env.plc.tagSource === "simulation"
                            ? Object.fromEntries(
                                  Object.entries(sensorCheck.readings)
                                      .filter(([, r]) => r.quality === "GOOD")
                                      .map(([k, r]) => [k, r.value])
                              )
                            : sensorCheck.derivedLegacy || {};
                    validation = sensorCheck.valid
                        ? { valid: true, data: simData, errors: sensorCheck.errors }
                        : { valid: false, data: null, errors: sensorCheck.errors };
                    if (sensorCheck.valid && sensorCheck.errors.length > 0) {
                        console.warn(
                            `Partial PLC tag read warning: ${sensorCheck.errors.slice(0, 4).join("; ")}`
                        );
                    }
                }
                this.lastRawValues = rawValues;

                if (!validation.valid) {
                    this.stats.invalidPolls += 1;
                    const message = `Invalid PLC data: ${validation.errors.join("; ")}`;
                    console.warn(message);
                    emitPLCError({
                        source: "validation",
                        message,
                        errors: validation.errors,
                        timestamp: new Date().toISOString()
                    });
                    return;
                }

                const now = new Date();
                this.sequenceCounter += 1;
                this.stats.validPolls += 1;
                this.plcState.lastReadAt = now.toISOString();
                this.plcState.lastError = null;

                const csvUtilities = sensorCheck?.valid
                    ? (() => {
                          const v = sensorCheck.snapshot.values;
                          const kw = v.kw_active_power ?? v.kw ?? null;
                          const steamTph = v.ft1_sai != null ? +(v.ft1_sai / 1000).toFixed(2) : null;
                          const freshWater = v.ft3_sai ?? null;
                          const hotWater = v.ft4_sai ?? null;
                          const chilledWater = v.ft7_sai ?? null;
                          const oilLph =
                              v.ft8_sai != null || v.ft9_sai != null
                                  ? +(((v.ft8_sai || 0) + (v.ft9_sai || 0)) * 1000).toFixed(1)
                                  : null;
                          const hasAny =
                              kw != null ||
                              steamTph != null ||
                              freshWater != null ||
                              hotWater != null ||
                              chilledWater != null ||
                              oilLph != null;
                          return hasAny
                              ? { kwh: kw, steam: steamTph, freshWater, hotWater, chilledWater, palmOil: oilLph }
                              : null;
                      })()
                    : null;

                if (sensorCheck?.valid) {
                    this.latestSensorSnapshot = {
                        sequence: this.sequenceCounter,
                        timestamp: now.toISOString(),
                        ...sensorCheck.snapshot
                    };
                }

                const mockExtras =
                    env.plc.tagSource === "simulation" ? null : await this.fetchMockSensorExtras();
                const baseMerged = {
                    ...validation.data,
                    tagSource: env.plc.tagSource,
                    connection: getPLCConnectionState(),
                    ...(csvUtilities ? { utilities: csvUtilities } : {}),
                    ...(sensorCheck?.valid
                        ? {
                              sensors: sensorCheck.snapshot,
                              readings: sensorCheck.snapshot.readings,
                              tagMetadata: activeTags.map((t) => ({
                                  key: t.canonicalKey,
                                  name: t.name,
                                  unit: t.unit,
                                  category: t.category,
                                  section: t.section,
                                  dataType: t.dataType
                              }))
                          }
                        : {})
                };
                const mergedData = mockExtras
                    ? { ...mockExtras, ...baseMerged, simulated: true }
                    : baseMerged;

                if (env.plc.tagSource === "legacy") {
                    console.log(
                        `[PLC LIVE] ${now.toISOString()} | Temp: ${validation.data.Temperature} °C | Pressure: ${validation.data.Pressure} bar | Motor: ${validation.data.MotorStatus ? "RUN" : "STOP"}`
                    );
                } else if (sensorCheck?.snapshot?.readings) {
                    const displayReadings = Object.values(sensorCheck.snapshot.readings)
                        .filter((r) => r.category !== "fault" && r.category !== "scaling")
                        .slice(0, 12)
                        .map((r) =>
                            `${r.key}: ${r.quality === "GOOD" && r.value !== null ? `${r.value}${r.unit ? ` ${r.unit}` : ""}` : "BAD"}`
                        );
                    console.log(
                        `[PLC LIVE] ${now.toISOString()} (${env.plc.tagSource}) | ${displayReadings.join(" | ")} | Valid: ${sensorCheck.snapshot.summary.validCount}/${sensorCheck.snapshot.summary.totalConfigured}`
                    );
                }

                const reading = {
                    sequence: this.sequenceCounter,
                    data: mergedData,
                    sensorSnapshot: sensorCheck?.valid ? sensorCheck.snapshot : null,
                    timestamp: now,
                    timestampMs: now.getTime()
                };
                this.latestReading = reading;

                if (
                    typeof validation.data.MotorStatus === "boolean" &&
                    validation.data.MotorStatus !== this.lastMotorStatus
                ) {
                    const prev = this.lastMotorStatus;
                    this.lastMotorStatus = validation.data.MotorStatus;
                    if (prev !== null) {
                        this.recordEvent(
                            validation.data.MotorStatus ? "MOTOR_STARTED" : "MOTOR_STOPPED",
                            validation.data.MotorStatus ? "info" : "warn",
                            `PLC MotorStatus changed to ${validation.data.MotorStatus ? "RUNNING" : "STOPPED"}`,
                            validation.data
                        );
                    }
                }

                emitPLCData({
                    ...reading.data,
                    sequence: reading.sequence,
                    timestamp: now.toISOString(),
                    isStale: false
                });

                // Store immediately on the very first valid reading or whenever dbLogInterval <= pollInterval;
                // otherwise dbLogTimer handles periodic DB writes while guarding against duplicates.
                if (this.lastPersistedSequence === null || env.db.logIntervalMs <= env.plc.pollIntervalMs) {
                    await this.persistReading(reading);
                }
            } catch (error) {
                this.stats.readErrors += 1;
                console.error("PLC poll error:", error.message);
                emitPLCError({
                    source: "plc",
                    message: error.message,
                    timestamp: new Date().toISOString()
                });
                await this.handlePLCDisconnect(error.message);
            } finally {
                this.isPolling = false;
                this.activePollPromise = null;
            }
        })();

        await this.activePollPromise;
    }

    async refreshScaleOverrides() {
        this.scaleOverrides = await getSensorScaleOverrides();
        if (this.lastRawValues && env.plc.tagSource !== "legacy") {
            const activeTags = getActivePollingTags(env.plc.tagSource);
            const sensorCheck = validateDynamicTagReadings(
                this.lastRawValues,
                this.scaleOverrides,
                env.plc.tagSource,
                activeTags
            );
            if (sensorCheck.valid && this.latestReading) {
                const now = new Date();
                this.latestSensorSnapshot = {
                    sequence: this.latestReading.sequence,
                    timestamp: now.toISOString(),
                    ...sensorCheck.snapshot
                };
                const extraFields =
                    env.plc.tagSource === "simulation"
                        ? Object.fromEntries(
                              Object.entries(sensorCheck.readings)
                                  .filter(([, r]) => r.quality === "GOOD")
                                  .map(([k, r]) => [k, r.value])
                          )
                        : sensorCheck.derivedLegacy || {};
                this.latestReading = {
                    ...this.latestReading,
                    data: {
                        ...this.latestReading.data,
                        ...extraFields,
                        sensors: sensorCheck.snapshot,
                        readings: sensorCheck.snapshot.readings
                    },
                    sensorSnapshot: sensorCheck.snapshot
                };
                emitPLCData({
                    ...this.latestReading.data,
                    sequence: this.latestReading.sequence,
                    timestamp: now.toISOString(),
                    isStale: false
                });
            }
        }
        return this.scaleOverrides;
    }

    async reloadTags() {
        if (this.activePollPromise) {
            await Promise.allSettled([this.activePollPromise]);
        }

        await loadTagCatalog();
        this.lastRawValues = null;

        if (this.running && env.plc.tagSource !== "legacy") {
            if (this.reconnectTimer) {
                clearTimeout(this.reconnectTimer);
                this.reconnectTimer = null;
            }
            await disconnectPLC();
            await this.attemptConnect();
            if (isPLCConnected()) {
                await this.pollOnce().catch((err) => {
                    console.warn("Post-reload poll warning:", err.message);
                });
            }
        }

        const catalog = getTagCatalogForMode(env.plc.tagSource);
        emitSyncEvent("tags:updated", catalog);
        emitPLCStatus(this.getStatusSnapshot());
        return catalog;
    }

    async start() {
        if (this.running) {
            return;
        }

        this.running = true;
        this.shuttingDown = false;
        this.stats.startedAt = new Date().toISOString();

        const dbHealth = await checkDBHealth();
        this.dbState.connected = dbHealth.connected;
        this.dbState.lastError = dbHealth.error;

        await loadTagCatalog();
        await this.refreshScaleOverrides().catch(() => {});

        // Initial connection attempt (non-fatal if PLC is temporarily offline).
        await this.attemptConnect();

        // Trigger an immediate first poll if already connected.
        if (isPLCConnected()) {
            this.pollOnce().catch((err) => {
                console.error("Initial poll error:", err.message);
            });
        }

        this.pollTimer = setInterval(() => {
            this.pollOnce().catch((err) => {
                console.error("Polling loop error:", err.message);
            });
        }, env.plc.pollIntervalMs);

        if (env.db.logIntervalMs > env.plc.pollIntervalMs) {
            this.dbLogTimer = setInterval(() => {
                this.persistReading(this.latestReading).catch((err) => {
                    console.error("DB logging loop error:", err.message);
                });
            }, env.db.logIntervalMs);
        }

        console.log(
            `PLC polling started (pollInterval=${env.plc.pollIntervalMs}ms, dbLogInterval=${env.db.logIntervalMs}ms)`
        );
    }

    async stop() {
        this.shuttingDown = true;
        this.running = false;

        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        if (this.dbLogTimer) {
            clearInterval(this.dbLogTimer);
            this.dbLogTimer = null;
        }
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        const pending = [this.activePollPromise, this.activeLogPromise].filter(Boolean);
        if (pending.length > 0) {
            await Promise.race([
                Promise.allSettled(pending),
                new Promise((resolve) => setTimeout(resolve, 3000))
            ]);
        }

        await disconnectPLC();
        console.log("PLC polling service stopped");
    }

    getLiveSnapshot() {
        if (!this.latestReading) {
            return null;
        }

        const ageMs = Date.now() - this.latestReading.timestampMs;
        const isOverlay = Boolean(this.latestReading.data?.testOverlay);
        return {
            ...this.latestReading.data,
            sequence: this.latestReading.sequence,
            timestamp: this.latestReading.timestamp.toISOString(),
            ageMs,
            isStale: isOverlay
                ? this.isReadingStale(this.latestReading)
                : !isPLCConnected() || this.isReadingStale(this.latestReading)
        };
    }

    getStatusSnapshot() {
        const connection = getPLCConnectionState();
        return {
            plc: {
                connected: connection.connected,
                state: connection.label,
                stateCode: connection.code,
                host: env.plc.host,
                port: env.plc.port,
                rack: env.plc.rack,
                slot: env.plc.slot,
                tagSource: env.plc.tagSource,
                variables: Object.keys(getActivePlcVariables()),
                ...this.plcState
            },
            database: {
                ...this.dbState
            },
            poller: {
                running: this.running,
                isPolling: this.isPolling,
                isLogging: this.isLogging,
                isReconnecting: this.isReconnecting,
                pollIntervalMs: env.plc.pollIntervalMs,
                dbLogIntervalMs: env.db.logIntervalMs,
                staleThresholdMs: env.plc.staleThresholdMs,
                logOnChangeOnly: env.db.logOnChangeOnly,
                ...this.stats
            },
            realtime: {
                connectedClients: getConnectedClientsCount()
            }
        };
    }
}

const pollingService = new PollingService();
export default pollingService;
