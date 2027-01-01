/**
 * Declarative registry of PLC variables.
 *
 * To add a new PLC variable in the future:
 * 1. Add an entry here with its S7 `address`, `type`, validation bounds, and optional `dbColumn`.
 * 2. If `dbColumn` is set, ensure the matching column exists in `plc_readings`.
 * Polling, validation, Socket.IO emission, and parameterized SQL storage update automatically.
 */
export const PLC_VARIABLES = {
    Temperature: {
        address: "DB1,REAL0",
        dbColumn: "temperature",
        type: "number",
        unit: "°C",
        min: -100,
        max: 500,
        required: true
    },
    Pressure: {
        address: "DB1,REAL4",
        dbColumn: "pressure",
        type: "number",
        unit: "bar",
        min: -1,
        max: 500,
        required: true
    },
    MotorStatus: {
        address: "DB1,X8.0",
        dbColumn: "motor_status",
        type: "boolean",
        unit: null,
        required: true
    }
};

export const SIMULATION_VARIABLES = {
    TT_01: "DB2,REAL2",
    TT_02: "DB2,REAL42"
};

export const SIMULATION_SENSOR_META = [
    {
        tagName: "TT_01",
        key: "tt_01",
        scaledKey: "tt_01_c",
        s7Address: "DB2,REAL2",
        dataType: "Real",
        unit: "°C",
        description: "Simulated Temperature Sensor -- TT-01"
    },
    {
        tagName: "TT_02",
        key: "tt_02",
        scaledKey: "tt_02_c",
        s7Address: "DB2,REAL42",
        dataType: "Real",
        unit: "°C",
        description: "Simulated Temperature Sensor -- TT-02"
    }
];

export const variables = Object.fromEntries(
    Object.entries(PLC_VARIABLES).map(([tag, config]) => [tag, config.address])
);

export const getDbMappedVariables = () =>
    Object.entries(PLC_VARIABLES)
        .filter(([, config]) => Boolean(config.dbColumn))
        .map(([tag, config]) => ({ tag, ...config }));
