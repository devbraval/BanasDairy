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

export const variables = Object.fromEntries(
    Object.entries(PLC_VARIABLES).map(([tag, config]) => [tag, config.address])
);

export const getDbMappedVariables = () =>
    Object.entries(PLC_VARIABLES)
        .filter(([, config]) => Boolean(config.dbColumn))
        .map(([tag, config]) => ({ tag, ...config }));
