import * as THREE from 'three';

export const CAMS = {
  overview: [
    [3, 30, 52],
    [3, 0, -6],
  ],
  raw: [
    [-29, 10, 21],
    [-26, 2, -3],
  ],
  process: [
    [-2, 10, 21],
    [-1, 2, -2],
  ],
  fry: [
    [20, 9, 19],
    [19, 2, -1],
  ],
  pack: [
    [39, 10, 22],
    [37, 2, -1],
  ],
  util: [
    [-12, 27, 8],
    [5, 1, -18],
  ],
};

export const TOUR_ORDER = ['overview', 'raw', 'process', 'fry', 'pack', 'util'];

export function createMaterials() {
  const std = (color, metal = 0.1, rough = 0.6, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      metalness: metal,
      roughness: rough,
      ...extra,
    });

  return {
    std,
    steel: std(0xdfe4ea, 0.9, 0.24),
    steelM: std(0xc4ccd5, 0.85, 0.38),
    galv: std(0xb8c0c8, 0.75, 0.45),
    dark: std(0x3a4350, 0.5, 0.5),
    frame: std(0x0d3b6e, 0.35, 0.5),
    yellow: std(0xf2b705, 0.2, 0.45),
    panel: std(0xf4f6f8, 0.05, 0.55),
    panel2: std(0xe6eaef, 0.05, 0.6),
    floor: std(0x7f888e, 0.05, 0.8),
    rubber: std(0x2b2f35, 0.0, 0.85),
    motor: std(0x1f5aa6, 0.4, 0.45),
    red: std(0xc62828, 0.3, 0.45),
    potato: std(0xc9a14e, 0.0, 0.85),
    fry: std(0xf4e2a3, 0.0, 0.7),
    water: std(0x4f9ad0, 0.1, 0.08, { transparent: true, opacity: 0.72 }),
    oil: std(0xd9921a, 0.2, 0.12, {
      emissive: 0x5a2c00,
      emissiveIntensity: 0.3,
    }),
    glass: std(0xbfe0f5, 0.1, 0.05, { transparent: true, opacity: 0.35 }),
    insul: std(0xd9dde2, 0.6, 0.35),
    cream: std(0xece3cf, 0.2, 0.5),
    tankBlue: std(0x6aa6d6, 0.1, 0.45),
    screen: std(0x0f2a4a, 0.2, 0.3, {
      emissive: 0x1d6fb8,
      emissiveIntensity: 0.6,
    }),
    pipe: {
      steam: std(0xd64b36, 0.4, 0.4),
      hw: std(0xf08a24, 0.4, 0.4),
      chw: std(0x2f80ed, 0.4, 0.4),
      oil: std(0xe2b012, 0.4, 0.4),
      water: std(0x20a37a, 0.4, 0.4),
      nh3: std(0x8e6bd8, 0.4, 0.4),
    },
  };
}

export const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const CY = (rt, rb, h, s = 28, open = false, ts = 0, tl = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, s, 1, open, ts, tl);

export function buildMachineConfigs(MAT, addMesh, legs, rails) {
  const { std } = MAT;

  return {
    hopper: {
      name: 'Receiving hopper',
      area: 'Raw material',
      x: -37,
      ly: 5.3,
      by: 4.4,
      bx: 1.3,
      kw: 7.5,
      desc: 'Raw potatoes from the cold store / trucks are tipped here and fed by conveyor to the washer.',
      build(g) {
        legs(g, 2.8, 2.8, 2.2);
        const h = addMesh(CY(2.1, 0.55, 2.4, 4), MAT.galv, 0, 3.3, 0, g);
        h.rotation.y = Math.PI / 4;
        const im = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          MAT.potato,
          160
        );
        im.castShadow = true;
        const d = new THREE.Object3D();
        for (let i = 0; i < 160; i++) {
          const r = Math.sqrt((i + 0.5) / 160) * 1.25;
          const a = i * 2.39996;
          d.position.set(
            Math.cos(a) * r,
            4.25 + ((i % 7) / 7) * 0.35 * (1.3 - r),
            Math.sin(a) * r
          );
          d.scale.set(1.3, 1, 1.1);
          d.rotation.set((i % 5) * 0.5, (i % 6) * 0.5, 0);
          d.updateMatrix();
          im.setMatrixAt(i, d.matrix);
        }
        g.add(im);
        addMesh(B(0.9, 0.6, 0.9), MAT.galv, 1.3, 1.6, 0, g);
      },
    },
    washer: {
      name: 'Destoner & drum washer',
      area: 'Raw material',
      x: -28,
      ly: 4.2,
      by: 3.1,
      bx: 2.8,
      kw: 15,
      desc: 'Rotating drum removes soil and stones. Fresh water flow FT-101.',
      build(g) {
        legs(g, 6.2, 2.2, 1.0);
        addMesh(B(6.2, 0.9, 2.2), MAT.steelM, 0, 1.4, 0, g);
        addMesh(B(5.9, 0.02, 1.9), MAT.water, 0, 1.86, 0, g, false);
        const drum = new THREE.Group();
        drum.position.set(0, 2.35, 0);
        g.add(drum);
        const dm = addMesh(
          CY(1.05, 1.05, 5.6, 32, true),
          std(0xcfd6dd, 0.85, 0.35, { side: THREE.DoubleSide }),
          0,
          0,
          0,
          drum
        );
        dm.rotation.z = Math.PI / 2;
        for (let i = -2; i <= 2; i++) {
          const t = addMesh(
            new THREE.TorusGeometry(1.08, 0.06, 8, 32),
            MAT.steel,
            i * 1.3,
            0,
            0,
            drum
          );
          t.rotation.y = Math.PI / 2;
        }
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * 6.28;
          addMesh(
            B(5.6, 0.05, 0.05),
            MAT.steel,
            0,
            Math.cos(a) * 1.06,
            Math.sin(a) * 1.06,
            drum
          );
        }
        addMesh(CY(0.32, 0.32, 0.8, 18), MAT.motor, 3.4, 1.6, 0.7, g).rotation.z =
          Math.PI / 2;
        return { drum };
      },
    },
    peeler: {
      name: 'Steam peeler',
      area: 'Peeling',
      x: -21,
      ly: 7.3,
      by: 6.4,
      bx: 1.7,
      kw: 11,
      loop: 'peel',
      desc: 'Pressure vessel rotates while steam at 12–18 bar loosens the skin, then flash-releases. Pressure PIC-201, steam FT-201.',
      build(g) {
        legs(g, 4, 3.2, 2.4, 0, 0, MAT.frame, 0.16);
        addMesh(B(4, 0.12, 3.2), std(0x8a949e, 0.6, 0.5), 0, 2.4, 0, g);
        rails(g, 0, 0, 4, 3.2, 2.46);
        for (let i = 0; i < 8; i++) {
          addMesh(B(0.9, 0.06, 0.3), MAT.galv, 2.3, 0.3 * i + 0.15, 1.2, g);
        }
        const piv = new THREE.Group();
        piv.position.set(0, 4.1, 0);
        piv.rotation.z = 0.38;
        g.add(piv);
        const vs = new THREE.Group();
        piv.add(vs);
        addMesh(CY(1, 1, 2.3, 36), MAT.steel, 0, 0, 0, vs);
        addMesh(
          new THREE.SphereGeometry(1, 36, 18, 0, 6.28, 0, Math.PI / 2),
          MAT.steel,
          0,
          1.15,
          0,
          vs
        );
        addMesh(
          new THREE.SphereGeometry(1, 36, 18, 0, 6.28, Math.PI / 2, Math.PI / 2),
          MAT.steel,
          0,
          -1.15,
          0,
          vs
        );
        addMesh(CY(0.3, 0.3, 0.4, 20), MAT.steelM, 0, 2.25, 0, vs);
        for (let k = 0; k < 3; k++) {
          addMesh(
            new THREE.TorusGeometry(1.01, 0.04, 8, 36),
            MAT.steelM,
            0,
            -0.8 + k * 0.8,
            0,
            vs
          ).rotation.x = Math.PI / 2;
        }
        [-1, 1].forEach((s) =>
          addMesh(B(0.25, 1.6, 0.25), MAT.frame, 0, 3.3, s * 1.15, g)
        );
        addMesh(CY(0.12, 0.12, 2.6, 12), MAT.dark, 0, 4.1, 0, g).rotation.x =
          Math.PI / 2;
        addMesh(CY(0.13, 0.13, 2.6, 12), MAT.steelM, -1.3, 6.4, 0, g);
        const gauge = addMesh(
          CY(0.18, 0.18, 0.06, 20),
          std(0xffffff, 0.1, 0.3),
          -1.05,
          5.3,
          0.4,
          g
        );
        gauge.rotation.x = Math.PI / 2;
        return { vs, vent: new THREE.Vector3(-22.3, 7.7, 0) };
      },
    },
    scrubber: {
      name: 'Brush scrubber & inspection',
      area: 'Peeling',
      x: -15,
      ly: 3.6,
      by: 2.4,
      bx: 1.9,
      kw: 14,
      desc: 'Brush rollers remove loosened peel; operators inspect on the lit belt.',
      build(g) {
        legs(g, 4, 1.8, 0.9);
        addMesh(B(4, 0.12, 1.8), MAT.steelM, 0, 0.95, 0, g);
        [-1, 1].forEach((s) =>
          addMesh(B(4, 0.7, 0.08), MAT.steel, 0, 1.35, s * 0.86, g)
        );
        [-1, 1].forEach((s) =>
          addMesh(B(0.08, 0.7, 1.8), MAT.steel, s * 1.96, 1.35, 0, g)
        );
        const brushes = [];
        for (let i = 0; i < 9; i++) {
          const b = addMesh(
            CY(0.19, 0.19, 1.6, 14),
            std(0x1d2430, 0, 0.95),
            -1.7 + i * 0.42,
            1.35,
            0,
            g
          );
          b.rotation.x = Math.PI / 2;
          brushes.push(b);
        }
        addMesh(CY(0.3, 0.3, 0.8, 18), MAT.motor, -2.3, 1.2, 0.7, g).rotation.z =
          Math.PI / 2;
        [-1, 1].forEach((s) =>
          addMesh(B(0.08, 2.2, 0.08), MAT.frame, 3.2 + s * 1.4, 1.1, 1, g)
        );
        addMesh(
          B(3, 0.12, 0.25),
          std(0xffffff, 0, 0.3, { emissive: 0xfff6d8, emissiveIntensity: 1.2 }),
          3.2,
          2.25,
          1,
          g
        );
        return { brushes };
      },
    },
    cutter: {
      name: 'Hydro cutter',
      area: 'Cutting',
      x: -8.9,
      ly: 5.2,
      by: 3.9,
      bx: 0.8,
      kw: 45,
      desc: 'Potatoes are pumped through a knife grid at ~15 m/s to make 9 mm or 6 mm strips. Pump pressure PT-301.',
      build(g) {
        addMesh(B(2, 1.3, 1.6), MAT.steelM, -0.6, 0.65, -0.1, g);
        addMesh(B(1.9, 0.02, 1.5), MAT.water, -0.6, 1.31, -0.1, g, false);
        const pump = addMesh(
          CY(0.38, 0.38, 0.7, 20),
          MAT.steel,
          0.9,
          0.5,
          -0.5,
          g
        );
        pump.rotation.z = Math.PI / 2;
        addMesh(CY(0.32, 0.32, 0.9, 18), MAT.motor, 1.7, 0.5, -0.5, g).rotation.z =
          Math.PI / 2;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.6, 0.55, -0.5),
          new THREE.Vector3(0.4, 2.2, -0.5),
          new THREE.Vector3(0.2, 3.6, -0.4),
          new THREE.Vector3(1, 3.9, 0),
          new THREE.Vector3(1.4, 3.2, 0),
          new THREE.Vector3(1.4, 2.2, 0),
        ]);
        addMesh(new THREE.TubeGeometry(curve, 48, 0.16, 12), MAT.steel, 0, 0, 0, g);
        addMesh(B(0.6, 0.6, 0.6), MAT.steelM, 1.4, 2, 0, g);
        addMesh(B(1.4, 0.12, 1.1), MAT.steelM, 1.6, 1.4, 0, g);
        legs(g, 1.4, 1.1, 1.35, 1.6, 0);
        return { pump };
      },
    },
    blancher: {
      name: 'Blancher',
      area: 'Blanching',
      x: -2,
      ly: 4.4,
      by: 3.3,
      bx: 2.5,
      kw: 15,
      loop: 'hw',
      desc: 'Strips are cooked in hot water to set texture and leach sugars. Hot water temperature is held by the HW PID (TIC-401).',
      build(g) {
        legs(g, 6.4, 1.8, 1.1);
        addMesh(B(6.4, 1.1, 1.8), MAT.steel, 0, 1.6, 0, g);
        const hood = addMesh(
          CY(0.92, 0.92, 6.4, 32, false, 0, Math.PI),
          MAT.steel,
          0,
          2.15,
          0,
          g
        );
        hood.rotation.set(Math.PI / 2, 0, Math.PI / 2);
        for (let i = -1; i <= 1; i++) {
          addMesh(B(0.9, 0.4, 0.04), MAT.glass, i * 2, 1.6, 0.92, g, false);
        }
        addMesh(
          B(5.8, 0.3, 0.02),
          std(0x5fa8d8, 0.1, 0.1, { emissive: 0x2a7ab8, emissiveIntensity: 0.35 }),
          0,
          1.55,
          0.91,
          g,
          false
        );
        [-1.8, 1.8].forEach((x) =>
          addMesh(CY(0.14, 0.14, 1, 12), MAT.steelM, x, 3.4, 0, g)
        );
        return {
          vents: [new THREE.Vector3(-3.8, 4, 0), new THREE.Vector3(-0.2, 4, 0)],
        };
      },
    },
    dryer: {
      name: 'Dryer',
      area: 'Drying',
      x: 6,
      ly: 4.6,
      by: 3.4,
      bx: -2.6,
      kw: 30,
      loop: 'dry',
      desc: 'Hot-air tunnel removes surface water before frying. Air temperature TIC-501.',
      build(g) {
        legs(g, 6, 2, 0.6);
        addMesh(B(6, 2.2, 2), MAT.panel, 0, 1.7, 0, g);
        for (let i = -2; i <= 2; i++) {
          addMesh(B(0.03, 2.1, 2.02), MAT.panel2, i * 1.2, 1.7, 0, g);
        }
        const fans = [];
        [-1.8, 0, 1.8].forEach((x) => {
          addMesh(CY(0.62, 0.62, 0.45, 28), MAT.steelM, x, 3.03, 0, g);
          const f = new THREE.Group();
          f.position.set(x, 3.3, 0);
          g.add(f);
          for (let k = 0; k < 5; k++) {
            const b = addMesh(B(0.52, 0.03, 0.16), MAT.dark, 0, 0, 0, f);
            b.position.set(
              Math.cos(k * 1.256) * 0.27,
              0,
              Math.sin(k * 1.256) * 0.27
            );
            b.rotation.y = -k * 1.256;
          }
          addMesh(CY(0.08, 0.08, 0.1, 10), MAT.dark, 0, 0, 0, f);
          fans.push(f);
        });
        addMesh(B(0.8, 1.3, 0.15), std(0xe8ecf1, 0.1, 0.5), 2.4, 1.7, 1.08, g);
        addMesh(B(0.35, 0.25, 0.02), MAT.screen, 2.4, 2.1, 1.16, g, false);
        return { fans };
      },
    },
    fryer: {
      name: 'Fryer',
      area: 'Frying',
      x: 14,
      ly: 6.2,
      by: 4.6,
      bx: -2.9,
      kw: 28,
      loop: 'fry',
      desc: 'Continuous par-fryer in palm oil at 170–180 °C. Oil temperature TIC-601, palm oil top-up FT-602.',
      build(g) {
        legs(g, 6.4, 2.1, 0.9);
        addMesh(B(6.4, 1, 2.1), MAT.steel, 0, 1.4, 0, g);
        const oil = addMesh(B(6.1, 0.02, 1.8), MAT.oil, 0, 1.91, 0, g, false);
        const pw = new THREE.Group();
        pw.position.set(0, 2.15, 0);
        g.add(pw);
        addMesh(CY(0.08, 0.08, 6, 12), MAT.steelM, 0, 0, 0, pw).rotation.z =
          Math.PI / 2;
        for (let k = 0; k < 6; k++) {
          const p = addMesh(B(6, 0.04, 0.5), MAT.steelM, 0, 0, 0, pw);
          p.position.set(0, Math.cos(k * 1.047) * 0.3, Math.sin(k * 1.047) * 0.3);
          p.rotation.x = k * 1.047;
        }
        addMesh(B(6.6, 0.9, 2.4), MAT.steel, 0, 3.25, 0, g);
        addMesh(B(6.6, 0.12, 2.5), MAT.steelM, 0, 2.8, 0, g);
        [-2.8, 2.8].forEach((x) =>
          [-1, 1].forEach((s) =>
            addMesh(CY(0.07, 0.07, 1.8, 10), MAT.steelM, x, 2.4, s * 1.15, g)
          )
        );
        addMesh(CY(0.38, 0.38, 9.3, 20), MAT.steel, -1.6, 8.3, 0, g);
        addMesh(CY(0.6, 0.38, 0.5, 20), MAT.steelM, -1.6, 13.1, 0, g);
        addMesh(B(1.4, 1.6, 1.2), std(0xb8442c, 0.3, 0.5), 3.9, 0.8, -1.4, g);
        addMesh(CY(0.25, 0.25, 1.6, 14), MAT.steelM, 3.9, 2.3, -1.4, g);
        return { pw, oil, stack: new THREE.Vector3(12.4, 13.5, 0) };
      },
    },
    shaker: {
      name: 'Defatting shaker',
      area: 'Frying',
      x: 19.6,
      ly: 2.6,
      by: 1.6,
      bx: 1,
      kw: 5,
      desc: 'Vibrating deck shakes off excess oil before freezing.',
      build(g) {
        legs(g, 2.6, 1.2, 0.6);
        for (let i = 0; i < 4; i++) {
          addMesh(CY(0.05, 0.05, 0.3, 8), MAT.dark, -1 + i * 0.66, 0.85, 0, g);
        }
        const deck = addMesh(B(2.6, 0.18, 1.2), MAT.steel, 0, 1.08, 0, g);
        return { deck };
      },
    },
    iqf: {
      name: 'IQF freezing tunnel',
      area: 'Freezing',
      x: 26,
      ly: 5.6,
      by: 3.9,
      bx: -3.4,
      kw: 75,
      loop: 'iqf',
      desc: 'Fluidised-bed tunnel freezes each fry individually with ammonia evaporators. Air TIC-801, product core target ≤ −18 °C.',
      build(g) {
        addMesh(B(8, 3.4, 3.6), MAT.panel, 0, 1.9, 0, g);
        for (let i = -3; i <= 3; i++) {
          addMesh(B(0.04, 3.42, 3.62), MAT.panel2, i * 1.15, 1.9, 0, g);
        }
        addMesh(B(8.04, 0.2, 3.64), MAT.steelM, 0, 0.25, 0, g);
        [-2.3, 0, 2.3].forEach((x) => {
          addMesh(B(1.6, 2.4, 0.06), std(0xdfe5ec, 0.7, 0.3), x, 1.9, 1.82, g);
          addMesh(B(0.08, 0.5, 0.08), MAT.steelM, x + 0.6, 1.9, 1.88, g);
        });
        [-4.02, 4.02].forEach((x) =>
          addMesh(B(0.06, 0.6, 1.1), MAT.dark, x, 1.25, 0, g)
        );
        [-2, 1.5].forEach((x) =>
          addMesh(CY(0.55, 0.55, 0.5, 24), MAT.steelM, x, 3.85, -0.5, g)
        );
        addMesh(B(0.9, 1.4, 0.3), std(0xe8ecf1, 0.1, 0.5), 3.5, 1.4, 2.05, g);
        addMesh(B(0.6, 0.4, 0.02), MAT.screen, 3.5, 1.7, 2.21, g, false);
        return {
          ends: [new THREE.Vector3(21.8, 1.3, 0), new THREE.Vector3(30.2, 1.3, 0)],
        };
      },
    },
    packing: {
      name: 'Weigher & bagger',
      area: 'Packing',
      x: 33.3,
      ly: 7.6,
      by: 6.2,
      bx: 1,
      kw: 25,
      desc: 'Multihead weigher doses fries into a vertical bagger (VFFS). Bags go to cartons and the cold store.',
      build(g) {
        [-1, 1].forEach((sx) =>
          [-1, 1].forEach((sz) =>
            addMesh(B(0.14, 5, 0.14), MAT.frame, sx * 1, 2.5, sz * 1, g)
          )
        );
        addMesh(B(2.3, 0.12, 2.3), std(0x8a949e, 0.6, 0.5), 0, 5, 0, g);
        rails(g, 0, 0, 2.3, 2.3, 5.06);
        const wh = new THREE.Group();
        wh.position.set(0, 5.7, 0);
        g.add(wh);
        addMesh(new THREE.ConeGeometry(0.5, 0.5, 24), MAT.steel, 0, 0.45, 0, wh);
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * 6.28;
          const b = addMesh(
            B(0.22, 0.32, 0.16),
            MAT.steel,
            Math.cos(a) * 0.75,
            0,
            Math.sin(a) * 0.75,
            wh
          );
          b.rotation.y = -a;
        }
        addMesh(CY(0.16, 0.4, 0.9, 20), MAT.steel, 0, 4.3, 0, g);
        addMesh(CY(0.13, 0.13, 1.6, 16), MAT.steel, 0, 3.1, 0, g);
        addMesh(B(1.4, 1.6, 1.1), std(0xe9edf2, 0.3, 0.4), 0, 2.6, 0, g);
        const roll = addMesh(
          CY(0.38, 0.38, 0.9, 24),
          std(0xf8fafc, 0.1, 0.35),
          -1.25,
          3.3,
          0,
          g
        );
        roll.rotation.x = Math.PI / 2;
        return { wh };
      },
    },
    coldstore: {
      name: 'Frozen store',
      area: 'Dispatch',
      x: 42,
      ly: 7.3,
      by: 6.6,
      bx: 2.5,
      kw: 55,
      desc: 'Packed fries are stored at −22 °C before dispatch.',
      build(g) {
        addMesh(B(7, 6.2, 9), MAT.panel, 0, 3.1, 0, g);
        for (let i = -3; i <= 3; i++) {
          addMesh(B(7.02, 0.04, 9.02), MAT.panel2, 0, 0.9 * i + 3.1, 0, g);
        }
        addMesh(B(7.3, 0.3, 9.3), MAT.steelM, 0, 6.35, 0, g);
        addMesh(B(3, 3.6, 0.1), std(0x9aa6b4, 0.5, 0.4), 0, 1.8, 4.52, g);
        for (let i = 0; i < 9; i++) {
          addMesh(
            B(3, 0.03, 0.12),
            std(0x7d8995, 0.5, 0.4),
            0,
            0.2 + i * 0.4,
            4.55,
            g,
            false
          );
        }
        addMesh(B(0.1, 0.8, 1.1), MAT.dark, -3.52, 1.3, 0, g);
        addMesh(B(2.2, 1, 1.4), MAT.steelM, 1.6, 7, -2, g);
        [
          [-1.8, 6],
          [0, 6],
          [1.8, 6],
        ].forEach(([x, z]) => {
          addMesh(
            B(1.2, 0.15, 1),
            std(0xa47b4b, 0, 0.8),
            x - 5,
            0.08,
            z,
            g
          );
          for (let k = 0; k < 3; k++) {
            addMesh(
              B(1.1, 0.4, 0.9),
              std(0xc9a36e, 0, 0.8),
              x - 5,
              0.35 + k * 0.42,
              z,
              g
            );
          }
        });
      },
    },
    boiler: {
      name: 'Steam boiler',
      area: 'Utilities',
      kind: 'util',
      x: -27,
      z: -18,
      ly: 6,
      by: 3.1,
      bx: -1.5,
      kw: 30,
      desc: 'Fire-tube boiler, 10.5 bar header. Steam totalizer FT-901 feeds the conversion cost.',
      build(g) {
        [-2, 2].forEach((x) => addMesh(B(0.4, 0.9, 2.4), MAT.dark, x, 0.45, 0, g));
        addMesh(
          CY(1.35, 1.35, 6.4, 36),
          std(0xd7dde4, 0.7, 0.3),
          0,
          1.9,
          0,
          g
        ).rotation.z = Math.PI / 2;
        for (let i = -2; i <= 2; i++) {
          addMesh(
            new THREE.TorusGeometry(1.37, 0.04, 8, 36),
            MAT.steelM,
            i * 1.4,
            1.9,
            0,
            g
          ).rotation.y = Math.PI / 2;
        }
        addMesh(CY(1.38, 1.38, 0.2, 36), MAT.steelM, 3.3, 1.9, 0, g).rotation.z =
          Math.PI / 2;
        addMesh(B(1, 1.2, 1.1), MAT.motor, 3.9, 1.9, 0, g);
        const flame = addMesh(
          CY(0.28, 0.28, 0.05, 20),
          std(0x331100, 0, 1, { emissive: 0xff6a00, emissiveIntensity: 0 }),
          3.42,
          2.6,
          0.6,
          g
        );
        flame.rotation.z = Math.PI / 2;
        addMesh(CY(0.42, 0.42, 13, 20), MAT.steelM, -3.6, 7.5, -1.4, g);
        addMesh(B(1.4, 0.6, 0.6), MAT.steelM, -3.2, 3.4, -0.7, g);
        addMesh(CY(0.7, 0.7, 1.8, 24), std(0xd7dde4, 0.7, 0.3), 1, 1, 2.2, g);
        return { flame, chim: new THREE.Vector3(-30.6, 14.2, -19.4) };
      },
    },
    hwsys: {
      name: 'Hot water system · HW PID',
      area: 'Utilities',
      kind: 'util',
      x: -11,
      z: -17,
      ly: 5.6,
      by: 4.1,
      bx: -1.6,
      kw: 15,
      loop: 'hw',
      desc: 'Steam heats water in a plate heat exchanger; the control valve (TIC-401) holds the blancher hot water setpoint.',
      build(g) {
        addMesh(CY(1, 1, 3.4, 32), MAT.insul, 0, 2, 0, g);
        for (let k = 0; k < 4; k++) {
          addMesh(
            new THREE.TorusGeometry(1.01, 0.03, 6, 32),
            MAT.steelM,
            0,
            0.8 + k * 0.8,
            0,
            g
          ).rotation.x = Math.PI / 2;
        }
        addMesh(
          new THREE.SphereGeometry(1, 32, 12, 0, 6.28, 0, Math.PI / 2),
          MAT.insul,
          0,
          3.7,
          0,
          g
        );
        const phe = new THREE.Group();
        phe.position.set(2.2, 0, 0);
        g.add(phe);
        addMesh(B(0.15, 2, 1), MAT.frame, -0.7, 1.1, 0, phe);
        addMesh(B(0.15, 2, 1), MAT.frame, 0.7, 1.1, 0, phe);
        for (let i = 0; i < 12; i++) {
          addMesh(
            B(0.06, 1.6, 0.85),
            std(0x9fb0c2, 0.7, 0.35),
            -0.55 + i * 0.1,
            1.1,
            0,
            phe
          );
        }
        addMesh(new THREE.SphereGeometry(0.22, 16, 12), MAT.steelM, 2.2, 2.6, 0.8, g);
        const stem = addMesh(
          CY(0.04, 0.04, 0.6, 8),
          MAT.steel,
          2.2,
          3,
          0.8,
          g
        );
        addMesh(
          new THREE.SphereGeometry(0.38, 20, 10, 0, 6.28, 0, Math.PI / 2),
          MAT.red,
          2.2,
          3.35,
          0.8,
          g
        );
        addMesh(CY(0.3, 0.3, 0.6, 16), MAT.motor, -1.6, 0.5, 1, g).rotation.z =
          Math.PI / 2;
        return { stem };
      },
    },
    chiller: {
      name: 'Chilled water & NH₃ plant · CHW PID',
      area: 'Utilities',
      kind: 'util',
      x: 4,
      z: -18,
      ly: 5.4,
      by: 2.6,
      bx: -2.3,
      kw: 40,
      loop: 'chw',
      desc: 'Ammonia compressors serve the IQF tunnel; the chiller holds the chilled water setpoint through TIC-701.',
      build(g) {
        addMesh(B(5, 2.2, 2.2), std(0xe2e6ea, 0.3, 0.45), 0, 1.1, 0, g);
        for (let i = -2; i <= 2; i++) {
          addMesh(B(0.04, 2.2, 2.24), MAT.panel2, i, 1.1, 0, g);
        }
        const fans = [];
        [-1.2, 1.2].forEach((x) => {
          addMesh(CY(0.75, 0.75, 0.3, 28), MAT.steelM, x, 2.35, 0, g);
          const f = new THREE.Group();
          f.position.set(x, 2.52, 0);
          g.add(f);
          for (let k = 0; k < 4; k++) {
            const b = addMesh(B(0.62, 0.03, 0.2), MAT.dark, 0, 0, 0, f);
            b.position.set(
              Math.cos(k * 1.57) * 0.32,
              0,
              Math.sin(k * 1.57) * 0.32
            );
            b.rotation.y = -k * 1.57;
          }
          fans.push(f);
        });
        addMesh(
          CY(0.65, 0.65, 4, 28),
          std(0xb9c2cc, 0.6, 0.35),
          0,
          0.95,
          2.2,
          g
        ).rotation.z = Math.PI / 2;
        [-1.5, 1.5].forEach((x) =>
          addMesh(B(0.3, 0.5, 0.9), MAT.dark, x, 0.25, 2.2, g)
        );
        addMesh(CY(0.8, 0.8, 2.8, 28), std(0x5e8fd0, 0.3, 0.4), 3.6, 1.4, 0, g);
        [-1, 0, 1].forEach((z) => {
          addMesh(
            CY(0.3, 0.3, 0.7, 16),
            MAT.motor,
            -3.4,
            0.45,
            z * 0.8,
            g
          ).rotation.z = Math.PI / 2;
        });
        return { fans };
      },
    },
    oiltank: {
      name: 'Palm oil tank',
      area: 'Utilities',
      kind: 'util',
      x: 14,
      z: -18,
      ly: 6,
      by: 4.6,
      bx: -1,
      kw: 5,
      desc: 'Palm oil storage. Fryer top-up is metered by FT-602 for the oil cost per MT.',
      build(g) {
        addMesh(CY(1.45, 1.45, 4.2, 36), MAT.cream, 0, 2.1, 0, g);
        addMesh(
          new THREE.SphereGeometry(1.45, 36, 10, 0, 6.28, 0, 0.5),
          MAT.cream,
          0,
          3.8,
          0,
          g
        );
        addMesh(B(0.12, 3.6, 0.06), MAT.glass, 1.2, 2.1, 0.85, g, false);
        const lvl = addMesh(
          B(0.1, 3.4, 0.04),
          std(0xe2a316, 0.2, 0.3, {
            emissive: 0x6b4200,
            emissiveIntensity: 0.5,
          }),
          1.2,
          2.1,
          0.87,
          g,
          false
        );
        for (let i = 0; i < 12; i++) {
          addMesh(B(0.5, 0.04, 0.04), MAT.yellow, -1.55, 0.35 * i + 0.3, 0, g);
        }
        addMesh(CY(0.28, 0.28, 0.6, 14), MAT.motor, 2, 0.4, 0, g).rotation.z =
          Math.PI / 2;
        return { lvl };
      },
    },
    watertank: {
      name: 'Fresh water & RO',
      area: 'Utilities',
      kind: 'util',
      x: 23,
      z: -18,
      ly: 5.4,
      by: 4,
      bx: -1.2,
      kw: 11,
      desc: 'Treated fresh water for washing, cutting and boiler make-up. Totalizer FT-902.',
      build(g) {
        addMesh(CY(1.6, 1.6, 3.8, 36), MAT.tankBlue, 0, 1.9, 0, g);
        addMesh(
          new THREE.SphereGeometry(1.6, 36, 10, 0, 6.28, 0, 0.45),
          MAT.tankBlue,
          0,
          3.5,
          0,
          g
        );
        addMesh(B(3, 0.15, 1.2), MAT.frame, 3.2, 0.6, 0, g);
        for (let i = 0; i < 4; i++) {
          addMesh(
            CY(0.17, 0.17, 2.8, 16),
            std(0xf5f7f9, 0.1, 0.35),
            2,
            1.1,
            -0.3,
            g
          ).rotation.z = Math.PI / 2;
        }
        for (let i = 0; i < 4; i++) {
          addMesh(
            CY(0.17, 0.17, 2.8, 16),
            std(0xf5f7f9, 0.1, 0.35),
            3.2,
            0.95,
            -0.3 + i * 0.2,
            g
          ).rotation.z = Math.PI / 2;
        }
      },
    },
    mcc: {
      name: 'Power · MCC & meters',
      area: 'Electrical',
      kind: 'util',
      x: 35.5,
      z: -19,
      ly: 3.8,
      by: 2.4,
      bx: -3.4,
      kw: 0,
      desc: 'Main incomer and motor control centre. Power meters log V, A, kW, kWh, PF and peak demand.',
      build(g) {
        for (let i = 0; i < 7; i++) {
          const x = -3 + i;
          addMesh(B(0.95, 2.3, 0.7), std(0xd9dee4, 0.3, 0.45), x, 1.15, 0, g);
          addMesh(B(0.32, 0.22, 0.02), MAT.screen, x, 1.75, 0.36, g, false);
          addMesh(B(0.04, 0.3, 0.04), MAT.dark, x + 0.35, 1.1, 0.37, g);
          for (let k = 0; k < 3; k++) {
            addMesh(
              CY(0.03, 0.03, 0.02, 8),
              std(k === 0 ? 0x22c55e : 0xf2a600, 0, 0.3, {
                emissive: k === 0 ? 0x22c55e : 0x000000,
                emissiveIntensity: 1,
              }),
              x - 0.25 + k * 0.12,
              1.45,
              0.36,
              g,
              false
            ).rotation.x = Math.PI / 2;
          }
        }
        addMesh(B(7.2, 0.2, 0.9), std(0x7d8995, 0.4, 0.5), 0, 2.42, 0, g);
        addMesh(B(1.6, 2.6, 1.4), std(0x8a949e, 0.4, 0.5), 5, 1.3, 0, g);
      },
    },
  };
}
