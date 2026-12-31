import React from 'react';
import { BANAS_LOGO_DATA_URI, VNERDS_LOGO_DATA_URI } from '../assets/logos';
import { usePlc } from '../hooks/usePlc';
import { fmtDt } from '../utils/conversions';

const SCREENS = [
  // { id: 'plant', label: '3D Plant' },
  { id: 'overview', label: 'SCADA' },
  { id: 'report', label: 'Day Report' },
  { id: 'entry', label: 'Data Entry' },
  { id: 'config', label: 'Configuration' },
];

export default function Header({ screen, onNavigate }) {
  const { wsConnected, plcConnected, dbConnected, live, status } = usePlc();

  let plcClass = 'conn-pill conn-err';
  let plcLabel = 'PLC: Disconnected';
  if (plcConnected && live && !live.isStale) {
    plcClass = 'conn-pill conn-ok';
    plcLabel = 'PLC: Connected';
  } else if (plcConnected) {
    plcClass = 'conn-pill conn-warn';
    plcLabel = 'PLC: Connected (stale)';
  }

  const dbClass = 'conn-pill ' + (dbConnected ? 'conn-ok' : 'conn-err');
  const dbLabel = 'DB: ' + (dbConnected ? 'Connected' : 'Disconnected');

  const wsClass = 'conn-pill ' + (wsConnected ? 'conn-ok' : 'conn-warn');
  const wsLabel = 'WS: ' + (wsConnected ? 'Live' : 'Reconnecting…');

  const lastTs = live?.timestamp || status?.database?.lastInsertAt;

  return (
    <header className="top">
      <img alt="Banas Dairy" src={BANAS_LOGO_DATA_URI} />
      <div className="vsep" />
      <div className="ttl">
        <b>Sanadar Potato Plant · Live Digital Twin</b>
      </div>
      <div
        className="conn-wrap"
        title="Live connection status to Siemens PLC, PostgreSQL and Socket.IO"
      >
        <span className={plcClass} id="plcConn">
          <i />
          {plcLabel}
        </span>
        <span className={dbClass} id="dbConn">
          <i />
          {dbLabel}
        </span>
        <span className={wsClass} id="wsConn">
          <i />
          {wsLabel}
        </span>
        <span className="conn-pill" id="lastUpd">
          Updated: {fmtDt(lastTs)}
        </span>
      </div>
      <div className="tabs" id="nav2">
        {SCREENS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={screen === s.id ? 'on' : ''}
            onClick={() => onNavigate(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="who">
        <span>Developed by</span>
        <img alt="v-nerds" src={VNERDS_LOGO_DATA_URI} />
      </div>
    </header>
  );
}
