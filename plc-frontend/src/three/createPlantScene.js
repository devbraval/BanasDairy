import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CSS2DRenderer,
  CSS2DObject,
} from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { BANAS_LOGO_DATA_URI } from '../assets/logos';
import { SCOL } from '../config/plcTags';
import { clamp } from '../utils/conversions';
import {
  B,
  CAMS,
  CY,
  buildMachineConfigs,
  createMaterials,
} from './machineDefs';

export function createPlantScene(stageEl, labelsEl, { onSelectMachine }) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stageEl.prepend(renderer.domElement);

  const labelR = new CSS2DRenderer({ element: labelsEl });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe6ee);
  scene.fog = new THREE.Fog(0xdfe6ee, 95, 190);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
  camera.position.set(3, 30, 52);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(3, 0, -6);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 6;
  controls.maxDistance = 140;

  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x6d737a, 0.45));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-30, 60, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -70,
    right: 70,
    top: 45,
    bottom: -45,
    near: 10,
    far: 160,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const resize = () => {
    const w = stageEl.clientWidth || window.innerWidth;
    const h = stageEl.clientHeight || window.innerHeight - 64;
    renderer.setSize(w, h);
    labelR.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const MAT = createMaterials();
  const { std } = MAT;

  function addMesh(geo, mat, x = 0, y = 0, z = 0, parent = scene, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function legs(g, w, d, h, x = 0, z = 0, mat = MAT.frame, t = 0.12) {
    [-1, 1].forEach((sx) =>
      [-1, 1].forEach((sz) =>
        addMesh(B(t, h, t), mat, x + sx * (w / 2 - t / 2), h / 2, z + sz * (d / 2 - t / 2), g)
      )
    );
    [-1, 1].forEach((sz) =>
      addMesh(B(w, 0.08, 0.08), mat, x, h * 0.35, z + sz * (d / 2 - t / 2), g)
    );
    [-1, 1].forEach((sx) =>
      addMesh(B(0.08, 0.08, d), mat, x + sx * (w / 2 - t / 2), h * 0.35, z, g)
    );
  }

  function rails(g, x, z, w, d, y) {
    const r = MAT.yellow;
    [
      [0, -d / 2, w, 0.06],
      [0, d / 2, w, 0.06],
    ].forEach(([dx, dz, len]) => {
      addMesh(B(len, 0.06, 0.06), r, x + dx, y + 1.05, z + dz, g);
      addMesh(B(len, 0.05, 0.05), r, x + dx, y + 0.55, z + dz, g);
    });
    [-w / 2, w / 2].forEach((dx) => {
      addMesh(B(0.06, 0.06, d), r, x + dx, y + 1.05, z, g);
    });
    const steps = Math.round(w / 1.2);
    for (let i = 0; i <= steps; i++) {
      const px = x - w / 2 + i * (w / steps);
      [-d / 2, d / 2].forEach((dz) =>
        addMesh(B(0.06, 1.05, 0.06), r, px, y + 0.52, z + dz, g)
      );
    }
  }

  function pipeRun(pts, r, mat) {
    const g = new THREE.Group();
    scene.add(g);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i]);
      const b = new THREE.Vector3(...pts[i + 1]);
      const len = a.distanceTo(b);
      if (len < 1e-3) continue;
      const m = addMesh(CY(r, r, len, 14), mat, 0, 0, 0, g);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize()
      );
      if (i > 0) addMesh(new THREE.SphereGeometry(r * 1.08, 12, 10), mat, a.x, a.y, a.z, g);
    }
    return g;
  }

  function beacon(g, x, y, z) {
    addMesh(CY(0.05, 0.05, 0.25, 10), MAT.dark, x, y + 0.12, z, g);
    const mat = std(0x9aa8ba, 0.1, 0.4, {
      emissive: 0x000000,
      emissiveIntensity: 1.6,
    });
    return addMesh(CY(0.11, 0.11, 0.26, 16), mat, x, y + 0.38, z, g);
  }

  const potTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(255,255,255,.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  /* Building */
  addMesh(B(104, 0.2, 48), MAT.floor, 2, -0.1, -5, scene, false);
  const lineMat = std(0xf2c300, 0, 0.6);
  const greenWalk = std(0x6f9a7a, 0.02, 0.8);
  addMesh(B(96, 0.01, 2.2), greenWalk, 2, 0.005, 4.4, scene, false);
  addMesh(B(96, 0.01, 2.2), greenWalk, 2, 0.005, -5.2, scene, false);
  [3.3, 5.5, -4.1, -6.3, -12.5].forEach((z) =>
    addMesh(B(96, 0.012, 0.12), lineMat, 2, 0.012, z, scene, false)
  );
  const colMat = std(0x24507f, 0.4, 0.5);
  for (let x = -46; x <= 50; x += 12) {
    addMesh(B(0.5, 15, 0.5), colMat, x, 7.5, -26.9);
    addMesh(B(0.9, 0.3, 0.9), MAT.dark, x, 0.15, -26.9);
    addMesh(B(0.35, 0.5, 5), colMat, x, 14.8, -24.6);
  }
  addMesh(B(98, 0.3, 0.3), colMat, 2, 14.6, -26.9);
  addMesh(B(98, 15, 0.3), MAT.panel2, 2, 7.5, -27.4, scene, false);
  for (let x = -46; x <= 50; x += 1.5) {
    addMesh(B(0.08, 15, 0.08), std(0xd3d9e0, 0.1, 0.6), x, 7.5, -27.2, scene, false);
  }
  const winMat = std(0xcfe6f7, 0.1, 0.1, {
    emissive: 0xbfdcf2,
    emissiveIntensity: 0.55,
  });
  addMesh(B(96, 1.6, 0.1), winMat, 2, 12, -27.15, scene, false);
  addMesh(B(0.3, 15, 42), MAT.panel2, -47.5, 7.5, -6, scene, false);
  addMesh(B(0.3, 15, 42), MAT.panel2, 51.5, 7.5, -6, scene, false);

  const texL = new THREE.TextureLoader();
  texL.load(BANAS_LOGO_DATA_URI, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    const w = std(0xffffff, 0, 0.6, { map: t });
    addMesh(new THREE.PlaneGeometry(8.2, 5.5), w, -38, 8, -27.2, scene, false);
    const w2 = std(0xffffff, 0, 0.6, { map: t });
    addMesh(new THREE.PlaneGeometry(2.6, 1.75), w2, 41.5, 4.6, 4.53, scene, false);
  });

  /* Machines */
  const MACH = {};
  const pickables = [];
  const defs = buildMachineConfigs(MAT, addMesh, legs, rails);
  Object.entries(defs).forEach(([id, o]) => {
    const g = new THREE.Group();
    g.position.set(o.x, 0, o.z || 0);
    scene.add(g);
    const parts = o.build(g) || {};
    const m = { id, g, parts, run: false, kind: o.kind || 'line', ...o };
    m.beacon = beacon(g, o.bx || 0, o.by || 3, o.bz || 0);
    g.traverse((c) => {
      if (c.isMesh) {
        c.userData.mid = id;
        pickables.push(c);
      }
    });
    const div = document.createElement('div');
    div.className = 'lbl' + (m.kind === 'util' ? ' u' : '');
    const b = document.createElement('b');
    const dot = document.createElement('i');
    b.appendChild(dot);
    b.appendChild(document.createTextNode(o.name));
    const span = document.createElement('span');
    div.appendChild(b);
    div.appendChild(span);
    div.onclick = () => {
      if (onSelectMachine) onSelectMachine(id);
    };
    const lo = new CSS2DObject(div);
    lo.position.set(o.lx || 0, o.ly || 4, o.lz || 0);
    g.add(lo);
    m.lbl = div;
    m.lblDot = dot;
    m.lblSpan = span;
    MACH[id] = m;
  });

  /* Conveyors */
  const LY = 1.1;
  const beltTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#2b3038';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#3b414b';
    for (let i = 0; i < 64; i += 8) x.fillRect(i, 0, 3, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const beltMat = std(0xffffff, 0, 0.85, { map: beltTex });
  const CONV = [
    [-35.5, -31.2],
    [-24.9, -22.9],
    [-19.1, -17.1],
    [-12.9, -10.4],
    [-7.6, -5.2],
    [1.2, 3.0],
    [9, 10.8],
    [17.2, 18.3],
    [20.9, 22],
    [30, 32.1],
    [34.6, 38.5],
  ];
  CONV.forEach(([a, b]) => {
    const len = b - a;
    const cx = (a + b) / 2;
    const g = new THREE.Group();
    scene.add(g);
    g.position.x = cx;
    const geo = new THREE.PlaneGeometry(len, 0.9);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / 1.2);
    const p = addMesh(geo, beltMat, 0, LY, 0, g, false);
    p.rotation.x = -Math.PI / 2;
    [-1, 1].forEach((s) =>
      addMesh(B(len, 0.2, 0.06), MAT.steelM, 0, LY - 0.05, s * 0.5, g)
    );
    const n = Math.max(2, Math.round(len / 1.6) + 1);
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + 0.1 + (i * (len - 0.2)) / (n - 1);
      [-1, 1].forEach((s) =>
        addMesh(B(0.08, LY - 0.1, 0.08), MAT.steelM, x, (LY - 0.1) / 2, s * 0.45, g)
      );
    }
  });

  /* Pipes */
  const RY = 6.4;
  for (let x = -30; x <= 37; x += 6) {
    [-10.2, -8].forEach((z) => addMesh(B(0.22, RY, 0.22), MAT.frame, x, RY / 2, z));
    addMesh(B(0.18, 0.22, 2.6), MAT.frame, x, RY - 0.1, -9.1);
  }
  addMesh(B(68, 0.15, 0.15), MAT.frame, 3.5, RY - 0.1, -10.2);
  addMesh(B(68, 0.15, 0.15), MAT.frame, 3.5, RY - 0.1, -8);
  const P = MAT.pipe;
  function util(from, fz, lane, to, toY, mat, r = 0.12, toZ = -0.2) {
    const y = RY + 0.15;
    const z = -10 + lane * 0.36;
    return pipeRun(
      [
        [from[0], from[1], fz],
        [from[0], y, fz],
        [from[0], y, z],
        [to, y, z],
        [to, y, toZ],
        [to, toY, toZ],
      ],
      r,
      mat
    );
  }
  util([-26, 3.2], -18, 0, -21.2, 5.9, P.steam, 0.15, -0.5);
  pipeRun(
    [
      [-26, 3.2, -18],
      [-26, RY + 0.15, -18],
      [-26, RY + 0.15, -10],
      [-8.8, RY + 0.15, -10],
      [-8.8, RY + 0.15, -17],
      [-8.8, 2.4, -17],
    ],
    0.15,
    P.steam
  );
  util([-26, 3.2], -18, 0, 6, 3.3, P.steam, 0.1, -0.8);
  util([-11, 3.9], -17, 1, -2, 3.1, P.hw, 0.12, -0.6);
  util([4, 2.6], -18, 2, 22.6, 3.7, P.chw, 0.12, -1.0);
  util([7.6, 1.6], -18, 3, 26, 3.7, P.nh3, 0.1, -1.3);
  util([14, 4.2], -18, 4, 14, 3.7, P.oil, 0.1, -0.7);
  util([23, 3.8], -18, 5, -28, 3.4, P.water, 0.11, -0.7);
  pipeRun(
    [
      [-9, RY + 0.15, -10 + 5 * 0.36],
      [-9, RY + 0.15, -0.3],
      [-9, 2.1, -0.3],
    ],
    0.09,
    P.water
  );

  /* Product flow instances (deterministic, active only when PLC MotorStatus === true) */
  const NITEM = 430;
  const X0 = -35.4;
  const X1 = 38.4;
  const HIDE = [
    [-31.2, -24.9],
    [-22.9, -19.1],
    [-17.1, -15.6],
    [-10.4, -7.6],
    [-5.2, 1.2],
    [3, 9],
    [10.8, 17.2],
    [22, 30],
    [32.1, 34.6],
  ];
  const potIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.15, 10, 8),
    MAT.potato,
    NITEM
  );
  const fryIM = new THREE.InstancedMesh(
    B(0.42, 0.075, 0.075),
    std(0xffffff, 0, 0.7),
    NITEM
  );
  const bagIM = new THREE.InstancedMesh(
    B(0.42, 0.62, 0.14),
    std(0xdbe9f7, 0.1, 0.5),
    NITEM
  );
  [potIM, fryIM, bagIM].forEach((m) => {
    m.castShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
  });
  const items = Array.from({ length: NITEM }, (_, i) => ({
    x: X0 + ((X1 - X0) * i) / NITEM,
    z: (((i * 73) % 100) / 100 - 0.5) * 0.6,
    r: ((i * 29) % 628) / 100,
    alive: false,
    bag: i % 7 === 0,
    slot: i % 5 !== 0,
  }));
  const cRaw = new THREE.Color(0xf3e1a2);
  const cFried = new THREE.Color(0xe3a73a);
  const cFrozen = new THREE.Color(0xf1e9d0);
  const dmy = new THREE.Object3D();

  function updItems(dx, feeding) {
    for (let i = 0; i < NITEM; i++) {
      const it = items[i];
      it.x += dx;
      if (it.x > X1) {
        it.x -= X1 - X0;
        it.alive = feeding && it.slot;
      }
      const hidden = !it.alive || HIDE.some(([a, b]) => it.x > a && it.x < b);
      const isPot = it.x < -7.6;
      const isBag = it.x > 34.6;
      dmy.rotation.set(0, it.r, 0);

      if (!hidden && isPot) {
        dmy.position.set(it.x, LY + 0.16, it.z);
        dmy.scale.set(1.25, 1, 1.05);
      } else {
        dmy.scale.set(0, 0, 0);
      }
      dmy.updateMatrix();
      potIM.setMatrixAt(i, dmy.matrix);

      if (!hidden && !isPot && !isBag) {
        dmy.position.set(it.x, LY + 0.05, it.z);
        dmy.scale.set(1, 1, 1);
      } else {
        dmy.scale.set(0, 0, 0);
      }
      dmy.rotation.set(0, it.r * 0.3, 0);
      dmy.updateMatrix();
      fryIM.setMatrixAt(i, dmy.matrix);
      fryIM.setColorAt(i, it.x < 10.8 ? cRaw : it.x < 22 ? cFried : cFrozen);

      if (!hidden && isBag && it.bag) {
        dmy.position.set(it.x, LY + 0.1, it.z * 0.3);
        dmy.rotation.set(Math.PI / 2, 0, 0);
        dmy.scale.set(1, 1, 1);
      } else {
        dmy.scale.set(0, 0, 0);
      }
      dmy.updateMatrix();
      bagIM.setMatrixAt(i, dmy.matrix);
    }
    potIM.instanceMatrix.needsUpdate =
      fryIM.instanceMatrix.needsUpdate =
      bagIM.instanceMatrix.needsUpdate =
        true;
    if (fryIM.instanceColor) fryIM.instanceColor.needsUpdate = true;
  }

  /* Particles */
  const PARTS = [];
  const pool = [];
  let particleSeed = 0;
  for (let i = 0; i < 260; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: potTex,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: 0xffffff,
      })
    );
    s.visible = false;
    scene.add(s);
    pool.push(s);
  }
  function emit(pos, o) {
    const s = pool.find((p) => !p.visible);
    if (!s) return;
    s.visible = true;
    particleSeed = (particleSeed + 1) % 360;
    const jitterX = Math.sin(particleSeed * 0.7) * 0.5 * (o.spread || 0.3);
    const jitterZ = Math.cos(particleSeed * 1.1) * 0.5 * (o.spread || 0.3);
    s.position.copy(pos).add(new THREE.Vector3(jitterX, 0, jitterZ));
    s.material.color.set(o.color || 0xffffff);
    PARTS.push({
      s,
      life: 0,
      max: o.life || 3,
      vy: o.vy ?? 0.8,
      vx: o.vx || 0,
      vz: o.vz || 0,
      s0: o.s0 || 0.6,
      s1: o.s1 || 2.4,
      a: o.a || 0.55,
    });
  }
  function updParts(dt) {
    for (let i = PARTS.length - 1; i >= 0; i--) {
      const p = PARTS[i];
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) {
        p.s.visible = false;
        PARTS.splice(i, 1);
        continue;
      }
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.s.position.z += p.vz * dt;
      const sc = p.s0 + (p.s1 - p.s0) * k;
      p.s.scale.set(sc, sc, sc);
      p.s.material.opacity = p.a * Math.sin(Math.PI * Math.min(1, k * 1.2));
    }
  }

  /* Selection ring & Raycaster */
  const ring = addMesh(
    new THREE.RingGeometry(2.6, 2.85, 64),
    new THREE.MeshBasicMaterial({
      color: 0x1aa3e8,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    }),
    0,
    0.03,
    0,
    scene,
    false
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;

  let selectedId = null;
  function setSelected(id) {
    selectedId = id;
    Object.values(MACH).forEach((m) =>
      m.lbl.classList.toggle('sel', m.id === id)
    );
    if (!id || !MACH[id]) {
      ring.visible = false;
      return;
    }
    const m = MACH[id];
    ring.visible = true;
    ring.position.set(m.g.position.x, 0.03, m.g.position.z);
    const box = new THREE.Box3().setFromObject(m.g);
    const s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.z) * 0.62 + 0.6;
    ring.scale.set(r / 2.7, r / 2.7, 1);
  }

  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let down = null;
  const onPointerDown = (e) => {
    down = [e.clientX, e.clientY];
  };
  const onPointerUp = (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1
    );
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit && onSelectMachine) {
      onSelectMachine(hit.object.userData.mid);
    }
  };
  const onDblClick = () => {
    if (selectedId) focusMachine(selectedId);
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('dblclick', onDblClick);

  let tween = null;
  function fly(pos, tgt, dur = 1.4) {
    tween = {
      p0: camera.position.clone(),
      t0: controls.target.clone(),
      p1: new THREE.Vector3(...pos),
      t1: new THREE.Vector3(...tgt),
      k: 0,
      dur,
    };
  }
  function flyToCam(key, dur = 1.4) {
    const c = CAMS[key];
    if (c) fly(c[0], c[1], dur);
  }
  function focusMachine(id) {
    const m = MACH[id];
    if (!m) return;
    const p = m.g.position;
    fly([p.x + 6, p.y + 7, p.z + 10], [p.x, 2, p.z]);
  }

  /* Live PLC state ref fed by React */
  const simState = {
    isActive: false,
    tempLive: null,
    presLive: null,
    motorStatus: null,
    statuses: {},
    renderPaused: false,
  };

  function updateState({
    verifiedLive,
    isLineActive,
    machineStatuses,
    selectedMachine,
    renderPaused,
  }) {
    simState.isActive = Boolean(isLineActive);
    simState.tempLive = verifiedLive?.Temperature ?? null;
    simState.presLive = verifiedLive?.Pressure ?? null;
    simState.motorStatus = verifiedLive?.MotorStatus ?? null;
    simState.statuses = machineStatuses || {};
    simState.renderPaused = Boolean(renderPaused);

    if (selectedMachine !== selectedId) {
      setSelected(selectedMachine);
    }

    const tVal =
      simState.tempLive != null
        ? `${simState.tempLive.toFixed(1)} °C`
        : 'Data unavailable';
    const pVal =
      simState.presLive != null
        ? `${simState.presLive.toFixed(2)} bar`
        : 'Data unavailable';

    Object.values(MACH).forEach((m) => {
      const st = simState.statuses[m.id] || 'alarm';
      m.lblDot.style.background = '#' + SCOL[st].toString(16).padStart(6, '0');
      if (m.id === 'blancher') m.lblSpan.textContent = tVal;
      else if (m.id === 'peeler') m.lblSpan.textContent = pVal;
      else if (m.id === 'mcc') {
        m.lblSpan.textContent =
          simState.motorStatus != null
            ? simState.motorStatus
              ? 'RUN'
              : 'STOP'
            : '—';
      } else {
        m.lblSpan.textContent = simState.isActive ? 'LINE RUN' : '—';
      }
    });
  }

  const clock3d = new THREE.Clock();
  const emT = {};
  let elapsed = 0;
  let rafId = 0;
  let destroyed = false;

  function animate() {
    if (destroyed) return;
    rafId = requestAnimationFrame(animate);
    const dtR = Math.min(clock3d.getDelta(), 0.1);
    elapsed += dtR;
    const active = simState.isActive;

    if (active) {
      MACH.washer.parts.drum.rotation.x += dtR * 1.2;
      MACH.peeler.parts.vs.rotation.y += dtR * 1.6;
      MACH.scrubber.parts.brushes.forEach((b, i) => {
        b.rotation.y += dtR * (i % 2 ? 9 : -9);
      });
      MACH.cutter.parts.pump.position.y = 0.5 + Math.sin(elapsed * 60) * 0.004;
      MACH.dryer.parts.fans.forEach((f) => {
        f.rotation.y += dtR * 8;
      });
      MACH.fryer.parts.pw.rotation.x += dtR * 0.8;
      MACH.shaker.parts.deck.position.x = Math.sin(elapsed * 45) * 0.03;
      MACH.packing.parts.wh.rotation.y += dtR * 0.6;
      MACH.chiller.parts.fans.forEach((f) => {
        f.rotation.y += dtR * 7;
      });
    }

    MACH.boiler.parts.flame.material.emissiveIntensity = active
      ? 1.4 + Math.sin(elapsed * 20) * 0.3
      : 0;
    MACH.fryer.parts.oil.material.emissiveIntensity =
      active && simState.tempLive != null
        ? 0.15 + clamp((simState.tempLive - 25) / 100, 0, 0.6)
        : 0.05;
    MACH.hwsys.parts.stem.position.y = 2.8 + (active ? 0.25 : 0);

    const em = (key, every, fn) => {
      emT[key] = (emT[key] || 0) + dtR;
      if (emT[key] > every) {
        emT[key] = 0;
        fn();
      }
    };
    if (active && simState.presLive != null && simState.presLive > 1) {
      em('peel', 0.12, () =>
        emit(MACH.peeler.parts.vent, {
          vy: 2.2,
          life: 2.0,
          s0: 0.5,
          s1: 2.6,
          a: 0.55,
          spread: 0.35,
        })
      );
    }
    if (active && simState.tempLive != null && simState.tempLive > 50) {
      em('bl', 0.3, () =>
        MACH.blancher.parts.vents.forEach((v) =>
          emit(v, { vy: 0.8, life: 2.2, s0: 0.35, s1: 1.5, a: 0.35 })
        )
      );
    }
    updParts(dtR);

    const sp = active ? 0.9 : 0;
    beltTex.offset.x -= (sp * dtR) / 1.2;
    updItems(sp * dtR, active);

    if (tween) {
      tween.k += dtR / tween.dur;
      const k =
        tween.k >= 1 ? 1 : (1 - Math.cos(Math.PI * tween.k)) / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, k);
      controls.target.lerpVectors(tween.t0, tween.t1, k);
      if (tween.k >= 1) tween = null;
    }

    if (ring.visible) {
      ring.material.opacity = 0.5 + Math.sin(elapsed * 4) * 0.3;
    }

    Object.values(MACH).forEach((m) => {
      const st = simState.statuses[m.id] || 'alarm';
      const mat = m.beacon.material;
      mat.color.setHex(SCOL[st]);
      mat.emissive.setHex(SCOL[st]);
      mat.emissiveIntensity =
        st === 'stop' ? 0 : st === 'run' ? 1.2 : Math.sin(elapsed * 8) > 0 ? 2 : 0.2;
    });

    controls.update();
    if (!simState.renderPaused) {
      renderer.render(scene, camera);
      labelR.render(scene, camera);
    }
  }
  animate();

  return {
    machines: Object.fromEntries(
      Object.entries(MACH).map(([id, m]) => [
        id,
        { id: m.id, name: m.name, area: m.area, desc: m.desc, kind: m.kind },
      ])
    ),
    flyToCam,
    focusMachine,
    setSelected,
    updateState,
    resize,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === stageEl) {
        stageEl.removeChild(renderer.domElement);
      }
      Object.values(MACH).forEach((m) => {
        if (m.lbl && m.lbl.parentNode) m.lbl.parentNode.removeChild(m.lbl);
      });
    },
  };
}
