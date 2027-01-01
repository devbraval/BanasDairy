const nodes7 = require("nodes7");

const plc = new nodes7();

const variables = {
    TT_01: "DB2,REAL2",
    TT_02: "DB2,REAL42"
};

plc.initiateConnection({
    host: "192.168.0.250",
    port: 102,
    rack: 0,
    slot: 1,
    timeout: 5000
}, (err) => {
    if (err) {
        console.error("Connection failed:", err);
        return;
    }

    console.log("PLC connected successfully");

    plc.setTranslationCB(tag => variables[tag]);
    plc.addItems(Object.keys(variables));

    plc.readAllItems((bad, values) => {
        if (bad) {
            console.error("Read failed:", values);
        } else {
            console.log("PLC Data:", values);
        }

        plc.dropConnection();
    });
});