// Starts plc-backend pointed at the local Mock Siemens S7 PLC server (keeps real PLC read-only).
process.env.PLC_IP = process.env.MOCK_PLC_HOST || '127.0.0.1';
process.env.PLC_PORT = process.env.MOCK_PLC_PORT || '1102';
process.env.MOCK_PLC_STATE_URL =
  process.env.MOCK_PLC_STATE_URL ||
  `http://${process.env.PLC_IP}:${process.env.MOCK_PLC_HTTP_PORT || '1103'}/sensor-state`;

await import('../server.js');
