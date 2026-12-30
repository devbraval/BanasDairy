import { spawn } from 'node:child_process';
import http from 'node:http';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitForBackend(port = 5000, maxAttempts = 20) {
  return new Promise((resolve) => {
    let attempts = 0;
    const check = () => {
      attempts += 1;
      const req = http.get(`http://127.0.0.1:${port}/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve(true);
        if (attempts >= maxAttempts) return resolve(false);
        setTimeout(check, 500);
      });
      req.on('error', () => {
        if (attempts >= maxAttempts) return resolve(false);
        setTimeout(check, 500);
      });
    };
    check();
  });
}

const children = [];
function startChild(name, scriptPath, extraEnv = {}) {
  const proc = spawn(process.execPath, [scriptPath], {
    cwd: process.cwd(),
    env: { ...process.env, ...extraEnv },
    stdio: 'inherit',
  });
  children.push(proc);
  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

console.log('Starting Sensor -> Mock S7 PLC -> Backend (PostgreSQL + React UI) pipeline...');
startChild('Mock S7 PLC', 'scripts/mock-plc-server.js');
await sleep(700);
startChild('PLC Backend + DB + Frontend', 'scripts/start-with-mock-plc.js');
await waitForBackend(Number(process.env.PORT || 5000));
startChild('Sensor Generator (2s Feed -> Mock PLC)', 'scripts/generate-all-data.js', {
  GEN_INTERVAL_MS: process.env.GEN_INTERVAL_MS || '2000',
});

const shutdown = () => {
  for (const c of children) {
    try {
      c.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
