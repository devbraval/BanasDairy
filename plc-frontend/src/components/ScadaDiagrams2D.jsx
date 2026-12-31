import React from 'react';

function fmt(v, dec = 2) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return Number(v).toFixed(dec);
}

/* Reusable SVG P&ID primitives */
function Valve({ x, y, vertical = false }) {
  return (
    <g transform={`translate(${x},${y})${vertical ? ' rotate(90)' : ''}`}>
      <polygon points="-7,-5 0,0 -7,5" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
      <polygon points="7,-5 0,0 7,5" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
      <line x1="0" y1="0" x2="0" y2="-7" stroke="#475569" strokeWidth="1.2" />
      <line x1="-4" y1="-7" x2="4" y2="-7" stroke="#475569" strokeWidth="1.2" />
    </g>
  );
}

function ControlValve({ x, y, vertical = false }) {
  return (
    <g transform={`translate(${x},${y})${vertical ? ' rotate(90)' : ''}`}>
      <polygon points="-7,-5 0,0 -7,5" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
      <polygon points="7,-5 0,0 7,5" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
      <line x1="0" y1="0" x2="0" y2="-11" stroke="#334155" strokeWidth="1.3" />
      <path d="M -9,-11 A 9,8 0 0,1 9,-11 Z" fill="#94a3b8" stroke="#334155" strokeWidth="1.2" />
    </g>
  );
}

function FlowArrow({ x, y, dir = 'right' }) {
  const rot = dir === 'left' ? 180 : dir === 'down' ? 90 : dir === 'up' ? -90 : 0;
  return (
    <polygon
      points="-4,-3.5 5,0 -4,3.5"
      fill="#1e293b"
      transform={`translate(${x},${y}) rotate(${rot})`}
    />
  );
}

function LabelBox({ x, y, w = 96, h = 34, lines = [], fontSize = 9.5 }) {
  const lineH = fontSize + 3;
  const maxLen = lines.reduce((m, s) => Math.max(m, String(s || '').length), 0);
  const boxW = Math.max(w, Math.round(maxLen * (fontSize * 0.6) + 14));
  const boxH = Math.max(h, lines.length * lineH + 10);
  const startY = y - ((lines.length - 1) * lineH) / 2 + fontSize * 0.35;
  return (
    <g>
      <rect
        x={x - boxW / 2}
        y={y - boxH / 2}
        width={boxW}
        height={boxH}
        rx="4"
        fill="#f8fafc"
        stroke="#94a3b8"
        strokeWidth="1"
      />
      {lines.map((ln, i) => (
        <text
          key={i}
          x={x}
          y={startY + i * lineH}
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight="700"
          fill="#0f2340"
        >
          {ln}
        </text>
      ))}
    </g>
  );
}

function TagReadout({ x, y, tag, value, unit, dec = 2, min, max, fault = false, pipeY }) {
  const numVal = value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
  const outMin = numVal !== null && min != null && Number.isFinite(Number(min)) && numVal < Number(min);
  const outMax = numVal !== null && max != null && Number.isFinite(Number(max)) && numVal > Number(max);
  const isErr = fault || outMin || outMax;

  return (
    <g>
      {pipeY != null && (
        <line
          x1={x}
          y1={pipeY > y ? y + 23 : y - 23}
          x2={x}
          y2={pipeY}
          stroke="#64748b"
          strokeWidth="1.3"
          strokeDasharray="3,3"
        />
      )}
      <rect
        x={x - 39}
        y={y - 23}
        width="78"
        height="46"
        rx="5"
        fill="#ffffff"
        stroke={isErr ? '#dc2626' : '#0d4c82'}
        strokeWidth={isErr ? '1.8' : '1.3'}
      />
      <rect
        x={x - 39}
        y={y - 23}
        width="78"
        height="16"
        rx="4"
        fill={isErr ? '#b91c1c' : '#e2e8f0'}
      />
      <text
        x={x}
        y={y - 11.5}
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fill={isErr ? '#ffffff' : '#0f2340'}
      >
        {tag}
      </text>
      <rect
        x={x - 35}
        y={y - 5}
        width="70"
        height="25"
        rx="3"
        fill={isErr ? '#dc2626' : '#0d4c82'}
      />
      <text
        x={x}
        y={y + 8}
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="800"
        fill="#ffffff"
      >
        {fmt(value, dec)}
      </text>
      <text
        x={x}
        y={y + 17.5}
        textAnchor="middle"
        fontSize="8.2"
        fontWeight="600"
        fill="#dbeafe"
      >
        {unit}
      </text>
    </g>
  );
}

function Tank({ x, y, w = 54, h = 76, labelLines = [] }) {
  return (
    <g>
      <defs>
        <linearGradient id="tankGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="45%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <ellipse cx={x} cy={y - h / 2} rx={w / 2} ry="8" fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} fill="url(#tankGrad)" stroke="#334155" strokeWidth="1.2" />
      <ellipse cx={x} cy={y + h / 2} rx={w / 2} ry="8" fill="#94a3b8" stroke="#334155" strokeWidth="1.2" />
      {labelLines.length > 0 && (
        <LabelBox x={x} y={y} w={w + 18} h={14 + labelLines.length * 11} lines={labelLines} />
      )}
    </g>
  );
}

function HopperTank({ x, y, w = 56, h = 72, labelLines = [] }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h * 0.65} fill="#cbd5e1" stroke="#334155" strokeWidth="1.2" />
      <polygon
        points={`${x - w / 2},${y - h / 2 + h * 0.65} ${x + w / 2},${y - h / 2 + h * 0.65} ${x + 10},${y + h / 2} ${x - 10},${y + h / 2}`}
        fill="#94a3b8"
        stroke="#334155"
        strokeWidth="1.2"
      />
      <line x1={x - w / 2 + 5} y1={y + h / 2 - 12} x2={x - w / 2 + 5} y2={y + h / 2 + 12} stroke="#334155" strokeWidth="3" />
      <line x1={x + w / 2 - 5} y1={y + h / 2 - 12} x2={x + w / 2 - 5} y2={y + h / 2 + 12} stroke="#334155" strokeWidth="3" />
      {labelLines.length > 0 && (
        <LabelBox x={x} y={y - h / 2 - 22} w={118} h={14 + labelLines.length * 11} lines={labelLines} />
      )}
    </g>
  );
}

function Pump({ x, y, label }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <circle cx="0" cy="0" r="16" fill="#0d4c82" stroke="#1e293b" strokeWidth="1.5" />
      <polygon points="-7,-9 11,0 -7,9" fill="none" stroke="#ffffff" strokeWidth="2" />
      {label && (
        <text x="0" y="29" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f2340">
          {label}
        </text>
      )}
    </g>
  );
}

function PidBox({ x, y, title, sp, outVal }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x="0" y="0" width="166" height="66" rx="4" fill="#ffffff" stroke="#334155" strokeWidth="1.2" />
      <rect x="0" y="0" width="46" height="66" fill="#f1f5f9" stroke="#cbd5e1" />
      <text x="23" y="14" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0f2340">MODE</text>
      <rect x="5" y="20" width="36" height="16" rx="2" fill="#0d4c82" />
      <text x="23" y="31" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">Auto</text>
      <rect x="5" y="41" width="36" height="16" rx="2" fill="#e2e8f0" />
      <text x="23" y="52" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">Manual</text>

      <text x="106" y="14" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0d3b6e">{title}</text>
      <text x="53" y="33" fontSize="9.5" fontWeight="700" fill="#334155">SetPoint:</text>
      <rect x="104" y="22" width="54" height="15" rx="2" fill="#eef5fc" stroke="#93c5fd" />
      <text x="131" y="33" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0d4c82">{fmt(sp, 2)}</text>

      <text x="53" y="53" fontSize="9.5" fontWeight="700" fill="#334155">Output:</text>
      <rect x="104" y="42" width="54" height="15" rx="2" fill="#eef5fc" stroke="#93c5fd" />
      <text x="131" y="53" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0d4c82">{fmt(outVal, 1)}%</text>
    </g>
  );
}

function ManifoldDrops({ x, headerY, direction = 'down', labelLines }) {
  const dir = direction === 'up' ? -1 : 1;
  const endY = headerY + dir * 108;
  const boxOffset = labelLines.length >= 3 ? 28 : 24;
  return (
    <g>
      <line x1={x} y1={headerY} x2={x} y2={endY} stroke="#334155" strokeWidth="1.5" />
      <Valve x={x} y={headerY + dir * 22} vertical />
      <Valve x={x} y={headerY + dir * 92} vertical />
      {[40, 58, 76].map((d) => {
        const py = headerY + dir * d;
        return (
          <g key={d}>
            <line x1={x - 16} y1={py} x2={x + 16} y2={py} stroke="#475569" strokeWidth="1.2" />
            <Valve x={x - 18} y={py} />
            <Valve x={x + 18} y={py} />
          </g>
        );
      })}
      <LabelBox x={x} y={endY + dir * boxOffset} w={78} h={34} lines={labelLines} fontSize={9.5} />
    </g>
  );
}

export default function ScadaDiagrams2D({
  sectionKey,
  scaled = {},
  values = {},
  scaling = {},
  faults = {},
  sensorScales = {},
}) {
  const getRange = (tagUpper) => {
    const ov = sensorScales?.[tagUpper];
    const min = ov?.minScale != null ? ov.minScale : scaling?.[`${tagUpper}SCL`] ?? values?.[`${tagUpper.toLowerCase()}scl`];
    const max = ov?.maxScale != null ? ov.maxScale : scaling?.[`${tagUpper}SCH`] ?? values?.[`${tagUpper.toLowerCase()}sch`];
    return { min, max };
  };

  if (sectionKey === 'compressor') {
    const ft06 = getRange('FT_06');
    const pt04 = getRange('PT_04');
    const topDrops = [
      { x: 560, lines: ['SP Cooker', 'Blancher', 'Retrograder'] },
      { x: 690, lines: ['Mixer'] },
      { x: 820, lines: ['SP Forming', 'Area'] },
      { x: 960, lines: ['SP Fryer &', 'Freezer Area'] },
      { x: 1090, lines: ['Packing', 'Area'] },
    ];
    const topFutures = [495, 625, 755, 890];
    const botDrops = [
      { x: 515, lines: ['Receiving', 'Area'] },
      { x: 615, lines: ['Steam', 'Peeler'] },
      { x: 715, lines: ['Cutting', 'Area'] },
      { x: 815, lines: ['FF Blancher', 'Area'] },
      { x: 915, lines: ['FF Dryer', 'Area'] },
      { x: 1015, lines: ['FF Fryer', 'Area'] },
      { x: 1110, lines: ['FF Freezer', 'Area'] },
    ];

    return (
      <svg viewBox="0 0 1180 460" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <text x="14" y="230" fontSize="11.5" fontWeight="800" fill="#0f2340">Air In</text>
        <polygon points="50,220 60,226 50,232" fill="#fff" stroke="#1e293b" strokeWidth="1.4" />
        {/* Main Air Pipe & Clear Bypass */}
        <line x1="60" y1="226" x2="310" y2="226" stroke="#1e293b" strokeWidth="2" />
        <polyline points="105,226 105,170 215,170 215,226" fill="none" stroke="#1e293b" strokeWidth="1.8" />
        <Valve x={82} y={226} />
        <Valve x={132} y={226} />
        <Valve x={188} y={226} />
        <Valve x={160} y={170} />
        <FlowArrow x={242} y={226} />

        {/* FT-06 cleanly above bypass valve, PT-04 cleanly above main line */}
        <TagReadout x={160} y={114} tag="FT-06" value={values.ft6_sai} unit="Nm³/hr" dec={1} min={ft06.min} max={ft06.max} fault={Boolean(faults.FT_06_FLT)} pipeY={170} />
        <TagReadout x={272} y={156} tag="PT-04" value={scaled.pt_04_bar} unit="Bar" dec={2} min={pt04.min} max={pt04.max} fault={Boolean(faults.PT_04_FLT)} pipeY={226} />

        {/* Air Receiver & Moisture Separator */}
        <polyline points="310,226 310,276 335,276" fill="none" stroke="#1e293b" strokeWidth="2" />
        <Tank x={362} y={286} w={54} h={76} labelLines={['Air', 'Receiver']} />
        <line x1="362" y1="332" x2="362" y2="390" stroke="#1e293b" strokeWidth="1.8" />
        <Valve x={362} y={360} vertical />
        <polyline points="389,270 402,270 402,226 1135,226" fill="none" stroke="#1e293b" strokeWidth="2" />
        <LabelBox x={428} y={226} w={74} h={36} lines={['Automatic', 'Moisture', 'Separator']} fontSize={9} />
        <FlowArrow x={655} y={226} />

        {topFutures.map((fx, i) => (
          <g key={i}>
            <line x1={fx} y1="226" x2={fx} y2="178" stroke="#334155" strokeWidth="1.4" />
            <Valve x={fx} y={200} vertical />
            <LabelBox x={fx} y={160} w={48} h={22} lines={['Future']} fontSize={9} />
          </g>
        ))}

        {topDrops.map((d) => (
          <ManifoldDrops key={d.x} x={d.x} headerY={226} direction="up" labelLines={d.lines} />
        ))}
        {botDrops.map((d) => (
          <ManifoldDrops key={d.x} x={d.x} headerY={226} direction="down" labelLines={d.lines} />
        ))}
      </svg>
    );
  }

  if (sectionKey === 'hotwater') {
    const tt06 = getRange('TT_06');
    const topDrops = [
      { x: 265, lines: ['Inspection', 'SP Line'], future: false },
      { x: 350, lines: ['F1', 'Future'], future: true },
      { x: 435, lines: ['Retrograder'], future: false },
      { x: 520, lines: ['F2', 'Future'], future: true },
      { x: 605, lines: ['Mixer For', 'SP Line'], future: false },
      { x: 690, lines: ['Rotameter'], future: true },
      { x: 775, lines: ['F3', 'Future'], future: true },
      { x: 860, lines: ['Forming', 'Area'], future: false },
      { x: 945, lines: ['SP', 'Freezer'], future: true },
      { x: 1030, lines: ['F4', 'Future'], future: true },
    ];
    const botDrops = [
      { x: 265, lines: ['Pre Washer', 'FF Line'] },
      { x: 385, lines: ['Trim', 'Table'] },
      { x: 505, lines: ['Cutting'] },
      { x: 625, lines: ['Blancher', '1 & 2'] },
      { x: 745, lines: ['Dryer'] },
      { x: 865, lines: ['FF', 'Freezer'] },
      { x: 985, lines: ['Freezer for', 'FF Line'] },
    ];

    return (
      <svg viewBox="0 0 1100 430" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <PidBox
          x={14}
          y={10}
          title="PID-02"
          sp={values.sp_pid2}
          outVal={values.pid_2_2 ?? values.pid_2 ?? (values.ao_pid_2 != null ? (values.ao_pid_2 / 27648) * 100 : null)}
        />

        {/* PHE & Steam / Water Inlets */}
        <text x="14" y="114" fontSize="11" fontWeight="700" fill="#0f2340">Steam In</text>
        <polyline points="68,110 102,110 102,148" fill="none" stroke="#1e293b" strokeWidth="1.8" />
        <ControlValve x={84} y={110} />
        <text x="155" y="114" fontSize="11" fontWeight="700" fill="#0f2340">Water In</text>
        <polyline points="150,110 126,110 126,148" fill="none" stroke="#1e293b" strokeWidth="1.8" />

        <rect x="88" y="148" width="52" height="58" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
        <line x1="102" y1="148" x2="102" y2="206" stroke="#64748b" strokeWidth="1.2" />
        <line x1="126" y1="148" x2="126" y2="206" stroke="#64748b" strokeWidth="1.2" />
        <text x="14" y="242" fontSize="11" fontWeight="700" fill="#0f2340">Condensate</text>
        <polyline points="102,206 102,238 80,238" fill="none" stroke="#1e293b" strokeWidth="1.8" />
        <text x="115" y="256" fontSize="11" fontWeight="700" fill="#0f2340">Hot Water</text>
        <polyline points="126,206 126,232 1065,232" fill="none" stroke="#1e293b" strokeWidth="2.2" />

        {/* TT-06 cleanly placed before first branch */}
        <TagReadout x={196} y={172} tag="TT-06" value={scaled.tt_06_c} unit="°C" dec={1} min={tt06.min} max={tt06.max} fault={Boolean(faults.TT_06_FLT)} pipeY={232} />
        <LabelBox x={562} y={210} w={74} h={18} lines={['DN50 / M.S.']} fontSize={9} />
        <FlowArrow x={562} y={232} />

        {topDrops.map((d) => (
          <g key={d.x}>
            <line x1={d.x} y1="232" x2={d.x} y2={d.future ? 156 : 92} stroke="#334155" strokeWidth="1.5" />
            <Valve x={d.x} y={194} vertical />
            <FlowArrow x={d.x} y={164} dir="up" />
            {!d.future && <Valve x={d.x} y={116} vertical />}
            <LabelBox x={d.x} y={d.future ? 132 : 66} w={74} h={30} lines={d.lines} fontSize={9} />
          </g>
        ))}

        {botDrops.map((d) => (
          <g key={d.x}>
            <line x1={d.x} y1="232" x2={d.x} y2="362" stroke="#334155" strokeWidth="1.5" />
            <Valve x={d.x} y={266} vertical />
            <FlowArrow x={d.x} y={298} dir="down" />
            <Valve x={d.x} y={336} vertical />
            <LabelBox x={d.x} y={384} w={80} h={32} lines={d.lines} fontSize={9.5} />
          </g>
        ))}
      </svg>
    );
  }

  if (sectionKey === 'filtrate') {
    const ft03 = getRange('FT_03');
    const tt01 = getRange('TT_01');
    const pt01 = getRange('PT_01');
    const topDrops = [
      ['Steam', 'Peeler'],
      ['Trim', 'Table'],
      ['FF Inspect', 'Line'],
      ['Blancher'],
      ['Dryer'],
      ['Fryer'],
      ['SP Line', 'Inspection'],
      ['Retro', 'Grader'],
      ['Former'],
      ['Fryer'],
    ];
    const botFutures = ['F1', 'F2', 'F3', 'F4'];

    return (
      <svg viewBox="0 0 1120 400" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <text x="12" y="226" fontSize="11" fontWeight="800" fill="#0f2340">Filtrate</text>
        <text x="12" y="239" fontSize="11" fontWeight="800" fill="#0f2340">Water</text>
        <polygon points="58,224 68,230 58,236" fill="#fff" stroke="#1e293b" strokeWidth="1.4" />
        <line x1="68" y1="230" x2="1085" y2="230" stroke="#1e293b" strokeWidth="2.2" />
        <polyline points="120,230 120,174 252,174 252,230" fill="none" stroke="#1e293b" strokeWidth="1.8" />
        <Valve x={92} y={230} />
        <Valve x={152} y={230} />
        <Valve x={220} y={230} />
        <Valve x={186} y={174} />

        {/* FT-03, TT-01, PT-01 spaced well apart */}
        <TagReadout x={186} y={114} tag="FT-03" value={values.ft3_sai} unit="m³/hr" dec={2} min={ft03.min} max={ft03.max} fault={Boolean(faults.FT_03_FLT)} pipeY={174} />
        <TagReadout x={298} y={156} tag="TT-01" value={scaled.tt_01_c} unit="°C" dec={1} min={tt01.min} max={tt01.max} fault={Boolean(faults.TT_01_FLT)} pipeY={230} />
        <TagReadout x={392} y={156} tag="PT-01" value={scaled.pt_01_bar} unit="Bar" dec={2} min={pt01.min} max={pt01.max} fault={Boolean(faults.PT_01_FLT)} pipeY={230} />

        {topDrops.map((lines, i) => {
          const x = 478 + i * 62;
          return (
            <g key={i}>
              <line x1={x} y1="230" x2={x} y2="100" stroke="#334155" strokeWidth="1.5" />
              <Valve x={x} y={202} vertical />
              <FlowArrow x={x} y={162} dir="up" />
              <Valve x={x} y={124} vertical />
              <LabelBox x={x} y={74} w={56} h={34} lines={lines} fontSize={9} />
            </g>
          );
        })}

        {/* Bottom Destoner + Future */}
        <line x1="495" y1="230" x2="495" y2="334" stroke="#334155" strokeWidth="1.5" />
        <Valve x={495} y={260} vertical />
        <polyline points="495,286 528,286 528,334" fill="none" stroke="#334155" strokeWidth="1.5" />
        <FlowArrow x={495} y={308} dir="down" />
        <FlowArrow x={528} y={308} dir="down" />
        <LabelBox x={512} y={354} w={76} h={28} lines={['Destoner']} />

        {botFutures.map((f, i) => {
          const x = 640 + i * 125;
          return (
            <g key={f}>
              <line x1={x} y1="230" x2={x} y2="334" stroke="#334155" strokeWidth="1.5" />
              <Valve x={x} y={264} vertical />
              <FlowArrow x={x} y={302} dir="down" />
              <LabelBox x={x} y={354} w={72} h={28} lines={[f, 'Future']} />
            </g>
          );
        })}
      </svg>
    );
  }

  if (sectionKey === 'softwater') {
    const ft04 = getRange('FT_04');
    const tt02 = getRange('TT_02');
    const pt02 = getRange('PT_02');
    const topUnits = [
      ['BA Dosing', 'Hopper'],
      ['SP', 'Blancher'],
      ['SP', 'Cooker'],
      ['SP Mash', 'Pumping'],
      ['SP', 'Shredder'],
      ['Former'],
      ['Extruder'],
      ['Batter Mixer', '& Applicator'],
      ['SP Paper', 'Filter'],
      ['SP Belt', 'Filter Tank'],
    ];
    const botUnits = [
      ['Expansion', 'Vessel'],
      ['Destoner'],
      ['After', 'Washer'],
      ['FF Mech.', 'Cutter'],
      ['FF Hydro', 'Cutter'],
      ['Silver', 'Remover'],
      ['Silver', 'Prod Tank'],
      ['Silver', 'Ret. Tank'],
      ['SP Prod', 'Tank'],
      ['Vert. Screw', 'Elevator'],
      ['FF', 'Blancher 1'],
      ['FF', 'Blancher 2'],
      ['SAPP', 'Dextrose'],
      ['FF Paper', 'Filter'],
      ['FF Belt', 'Filter'],
      ['HD21', 'EL3150'],
      ['Hot Water', 'Generator'],
    ];

    return (
      <svg viewBox="0 0 1360 440" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <text x="12" y="218" fontSize="11" fontWeight="800" fill="#0f2340">Soft</text>
        <text x="12" y="231" fontSize="11" fontWeight="800" fill="#0f2340">Water</text>
        <polygon points="48,216 58,222 48,228" fill="#fff" stroke="#1e293b" strokeWidth="1.4" />
        <line x1="58" y1="222" x2="1335" y2="222" stroke="#1e293b" strokeWidth="2.2" />
        <Valve x={78} y={222} />

        {/* Well-spaced sensor tags */}
        <TagReadout x={132} y={160} tag="FT-04" value={values.ft4_sai} unit="m³/hr" dec={2} min={ft04.min} max={ft04.max} fault={Boolean(faults.FT_04_FLT)} pipeY={222} />
        <TagReadout x={224} y={160} tag="TT-02" value={scaled.tt_02_c} unit="°C" dec={1} min={tt02.min} max={tt02.max} fault={Boolean(faults.TT_02_FLT)} pipeY={222} />
        <TagReadout x={316} y={160} tag="PT-02" value={scaled.pt_02_bar} unit="Bar" dec={2} min={pt02.min} max={pt02.max} fault={Boolean(faults.PT_02_FLT)} pipeY={222} />

        {[396, 466].map((x, idx) => (
          <g key={x}>
            <line x1={x} y1="222" x2={x} y2="160" stroke="#334155" strokeWidth="1.4" />
            <Valve x={x} y={190} vertical />
            <LabelBox x={x} y={142} w={56} h={28} lines={[`F${idx + 1}`, 'Future']} fontSize={9} />
          </g>
        ))}

        {topUnits.map((lines, i) => {
          const x = 550 + i * 76;
          return (
            <g key={i}>
              <line x1={x} y1="222" x2={x} y2="92" stroke="#334155" strokeWidth="1.4" />
              <Valve x={x} y={136} vertical />
              <FlowArrow x={x} y={172} dir="up" />
              <LabelBox x={x} y={66} w={68} h={34} lines={lines} fontSize={9} />
            </g>
          );
        })}

        {botUnits.map((lines, i) => {
          const x = 140 + i * 72;
          return (
            <g key={i}>
              <line x1={x} y1="222" x2={x} y2="352" stroke="#334155" strokeWidth="1.4" />
              <Valve x={x} y={302} vertical />
              <FlowArrow x={x} y={266} dir="down" />
              <LabelBox x={x} y={378} w={64} h={34} lines={lines} fontSize={8.8} />
            </g>
          );
        })}
      </svg>
    );
  }

  if (sectionKey === 'peelwaste') {
    return (
      <svg viewBox="0 0 960 320" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <rect x="65" y="145" width="115" height="90" rx="4" fill="#f8fafc" stroke="#475569" strokeWidth="1.4" />
        <Pump x={122} y={178} label="PEEL PUMP" />
        <line x1="180" y1="190" x2="800" y2="190" stroke="#1e293b" strokeWidth="2.2" />
        <FlowArrow x={225} y={190} />
        <FlowArrow x={405} y={190} />
        <FlowArrow x={605} y={190} />

        <line x1="255" y1="190" x2="255" y2="132" stroke="#334155" strokeWidth="1.5" />
        <Valve x={255} y={148} vertical />
        <FlowArrow x={255} y={168} dir="up" />

        {[325, 520, 710].map((x, idx) => (
          <g key={idx}>
            <line x1={x} y1="190" x2={x} y2="105" stroke="#334155" strokeWidth="1.6" />
            <Valve x={x} y={145} vertical />
            <FlowArrow x={x} y={168} dir="up" />
            <LabelBox x={x} y={76} w={110} h={42} lines={['Air Pumping', 'Point']} />
          </g>
        ))}

        <Valve x={775} y={190} />
        <LabelBox x={860} y={190} w={110} h={48} lines={['Outside Plant']} />
      </svg>
    );
  }

  if (sectionKey === 'chilled') {
    const ft07 = getRange('FT_07');
    const tt03 = getRange('TT_03');
    const pt03 = getRange('PT_03');
    const tt04 = getRange('TT_04');
    const ft05 = getRange('FT_05');

    return (
      <svg viewBox="0 0 1080 430" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <text x="14" y="135" fontSize="11" fontWeight="800" fill="#0f2340">Chilled</text>
        <text x="14" y="148" fontSize="11" fontWeight="800" fill="#0f2340">Water</text>
        <polygon points="56,134 66,140 56,146" fill="#fff" stroke="#1e293b" strokeWidth="1.4" />
        <line x1="66" y1="140" x2="575" y2="140" stroke="#1e293b" strokeWidth="2.2" />
        <FlowArrow x={375} y={140} />

        {/* Well-spaced FT-07, TT-03, PT-03 */}
        <TagReadout x={125} y={84} tag="FT-07" value={values.ft7_sai} unit="m³/hr" dec={2} min={ft07.min} max={ft07.max} fault={Boolean(faults.FT_07_FLT)} pipeY={140} />
        <TagReadout x={220} y={84} tag="TT-03" value={scaled.tt_03_c} unit="°C" dec={1} min={tt03.min} max={tt03.max} fault={Boolean(faults.TT_03_FLT)} pipeY={140} />
        <TagReadout x={315} y={84} tag="PT-03" value={scaled.pt_03_bar} unit="Bar" dec={2} min={pt03.min} max={pt03.max} fault={Boolean(faults.PT_03_FLT)} pipeY={140} />

        {/* Return header & Retrograder */}
        <polygon points="48,162 38,168 48,174" fill="#fff" stroke="#1e293b" strokeWidth="1.4" />
        <line x1="48" y1="168" x2="555" y2="168" stroke="#1e293b" strokeWidth="1.8" />
        <FlowArrow x={158} y={168} dir="left" />

        <LabelBox x={535} y={48} w={112} h={22} lines={['Retrograder']} />
        {[495, 522, 549, 575].map((x) => (
          <g key={x}>
            <line x1={x} y1="140" x2={x} y2="68" stroke="#334155" strokeWidth="1.4" />
            <Valve x={x} y={104} vertical />
          </g>
        ))}

        {/* PID-01 cleanly left of supply drop */}
        <PidBox
          x={235}
          y={184}
          title="PID-01"
          sp={values.sp_pid1}
          outVal={values.pid_1_1 ?? values.pid_1 ?? (values.ao_pid_1 != null ? (values.ao_pid_1 / 27648) * 100 : null)}
        />

        {/* PHE Chiller, Control Valve & TT-04 — zero overlap */}
        <line x1="462" y1="140" x2="462" y2="296" stroke="#1e293b" strokeWidth="1.8" />
        <ControlValve x={462} y={248} vertical />
        <rect x="405" y="296" width="68" height="56" fill="#ffffff" stroke="#334155" strokeWidth="1.6" />
        <LabelBox x={532} y={324} w={106} h={42} lines={['PHE Type Chiller', '(500 L/hr)']} />

        {/* Outlet pipe from PHE left to Direct Mixing & TT-04 */}
        <line x1="405" y1="340" x2="290" y2="340" stroke="#334155" strokeWidth="1.6" />
        <TagReadout x={325} y={290} tag="TT-04" value={scaled.tt_04_c} unit="°C" dec={1} min={tt04.min} max={tt04.max} fault={Boolean(faults.TT_04_FLT)} pipeY={340} />

        {/* RO Water Header & FT-05 cleanly separated */}
        <line x1="630" y1="88" x2="1030" y2="88" stroke="#1e293b" strokeWidth="2.2" />
        <TagReadout x={700} y={40} tag="FT-05" value={values.ft5_sai} unit="m³/hr" dec={2} min={ft05.min} max={ft05.max} fault={Boolean(faults.FT_05_FLT)} pipeY={88} />
        <LabelBox x={885} y={56} w={128} h={24} lines={['RO Water Header']} />

        {/* Batter Mixing (Direct Water Use) */}
        <polyline points="145,326 145,274 422,274 422,296" fill="none" stroke="#334155" strokeWidth="1.5" />
        <LabelBox x={145} y={352} w={122} h={40} lines={['Batter Mixing', '(Direct Water Use)']} />

        {/* Batter Application & Mixing Units (Indirect Chilled Water) */}
        <polyline points="462,212 995,212 995,256" fill="none" stroke="#334155" strokeWidth="1.5" />
        <polyline points="825,212 825,256" fill="none" stroke="#334155" strokeWidth="1.5" />
        <LabelBox x={825} y={282} w={132} h={46} lines={['Batter Application Unit', '(Indirect Chilled Water)']} />
        <LabelBox x={995} y={282} w={132} h={46} lines={['Batter Mixing Unit', '(Indirect Chilled Water)']} />
        <polyline points="825,305 825,382 260,382 260,168" fill="none" stroke="#334155" strokeWidth="1.5" />
        <polyline points="995,305 995,398 290,398 290,340" fill="none" stroke="#334155" strokeWidth="1.5" />
        <LabelBox x={910} y={348} w={96} h={22} lines={['Quick Fit Hose']} />
      </svg>
    );
  }

  if (sectionKey === 'oil') {
    const ft08 = getRange('FT_08');
    const tt07 = getRange('TT_07');
    const ft09 = getRange('FT_09');
    const tt08 = getRange('TT_08');

    return (
      <svg viewBox="0 0 1040 410" style={{ width: '100%', height: 'auto', display: 'block', background: '#e5e7eb', borderRadius: 8 }}>
        <HopperTank x={98} y={210} labelLines={['Main Oil', 'Tank']} />
        <line x1="126" y1="204" x2="275" y2="204" stroke="#1e293b" strokeWidth="2.2" />
        <Valve x={170} y={204} />

        {/* Filter */}
        <rect x="210" y="180" width="30" height="44" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" />
        <text x="225" y="240" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f2340">Filter</text>

        {/* Parallel Pumps */}
        <polyline points="275,204 275,152 485,152 485,204" fill="none" stroke="#1e293b" strokeWidth="2" />
        <polyline points="275,204 275,256 485,256 485,204" fill="none" stroke="#1e293b" strokeWidth="2" />
        <Valve x={305} y={152} />
        <Valve x={432} y={152} />
        <Valve x={305} y={256} />
        <Valve x={432} y={256} />
        <Pump x={368} y={152} label="Pump" />
        <Pump x={368} y={256} label="Pump" />

        {/* Split to FF Line & SP Line */}
        <line x1="485" y1="204" x2="540" y2="204" stroke="#1e293b" strokeWidth="2.2" />
        <polyline points="540,204 540,126 910,126" fill="none" stroke="#1e293b" strokeWidth="2.2" />
        <polyline points="540,204 540,282 910,282" fill="none" stroke="#1e293b" strokeWidth="2.2" />

        {/* Heat Tracing Icons */}
        {[126, 282].map((hy, idx) => (
          <g key={idx}>
            <circle cx="615" cy={hy} r="18" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.4" />
            <polyline points={`599,${hy} 608,${hy - 9} 622,${hy + 9} 631,${hy}`} fill="none" stroke="#e0533d" strokeWidth="1.6" />
            <LabelBox x={615} y={hy + 32} w={74} h={20} lines={['Heat Tracing']} />
          </g>
        ))}

        {/* Sensor Tags cleanly spaced above pipes */}
        <TagReadout x={715} y={76} tag="FT-08" value={values.ft8_sai} unit="m³/hr" dec={4} min={ft08.min} max={ft08.max} fault={Boolean(faults.FT_08_FLT)} pipeY={126} />
        <TagReadout x={818} y={76} tag="TT-07" value={scaled.tt_07_c} unit="°C" dec={1} min={tt07.min} max={tt07.max} fault={Boolean(faults.TT_07_FLT)} pipeY={126} />

        <TagReadout x={715} y={232} tag="FT-09" value={values.ft9_sai} unit="m³/hr" dec={4} min={ft09.min} max={ft09.max} fault={Boolean(faults.FT_09_FLT)} pipeY={282} />
        <TagReadout x={818} y={232} tag="TT-08" value={scaled.tt_08_c} unit="°C" dec={1} min={tt08.min} max={tt08.max} fault={Boolean(faults.TT_08_FLT)} pipeY={282} />

        <HopperTank x={946} y={140} labelLines={['Fresh Oil Tank', 'for FF Line']} />
        <HopperTank x={946} y={298} labelLines={['Fresh Oil Tank', 'for SP Line']} />

        {/* Temperature Control Panel routed cleanly */}
        <polyline points="505,318 505,32 818,32 818,53" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4,3" />
        <polyline points="525,318 525,192 818,192 818,209" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4,3" />
        <rect x="458" y="318" width="96" height="72" rx="4" fill="#ffffff" stroke="#334155" strokeWidth="1.4" />
        <rect x="466" y="325" width="80" height="58" fill="#f8fafc" stroke="#94a3b8" />
        <text x="506" y="345" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f2340">Temperature</text>
        <text x="506" y="359" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f2340">Control</text>
        <text x="506" y="373" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f2340">Panel</text>
      </svg>
    );
  }

  return null;
}
