// The hero storage rack: a small procedural three.js scene (no external models or textures).
// Loaded lazily by site.ts, never under prefers-reduced-motion. Everything here is built from primitives.
import {
  ACESFilmicToneMapping, Box3, Color, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  PointLight, Raycaster, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Theme = 'light' | 'dark';
export interface SceneOptions {
  host: HTMLElement; // .hero-visual
  zone: HTMLElement; // where the shelf sits
  phone: HTMLElement; // where scanned items fly to
  theme: Theme;
  label: string;
  still?: boolean; // poster capture: no sway
  onPick(id: string): void;
}
export interface SceneApi {
  scan(id: string, onArrive: () => void): void;
  setTheme(t: Theme): void;
  reset(): void;
  has(id: string): boolean;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const back = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

const std = (color: number, o: Partial<{ roughness: number; metalness: number; opacity: number; emissive: number }> = {}) => {
  const m = new MeshStandardMaterial({ color, roughness: o.roughness ?? 0.72, metalness: o.metalness ?? 0 });
  if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; }
  if (o.emissive !== undefined) m.emissive = new Color(o.emissive);
  return m;
};
function mesh(geo: any, mat: any, x = 0, y = 0, z = 0, shadow = true) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
const cyl = (r: number, h: number, r2 = r, seg = 28) => new CylinderGeometry(r2, r, h, seg);
const rbox = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, r);

export function createScene(o: SceneOptions): SceneApi | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', o.label);
  o.host.appendChild(canvas);

  const scene = new Scene();
  const FOV = 26, CAM_Z = 15;
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);
  const visH = (z: number) => 2 * (CAM_Z - z) * Math.tan((FOV * Math.PI) / 360);

  // ---- lights
  const hemi = new HemisphereLight(0xffffff, 0xd5ddd8, 2.2);
  const sun = new DirectionalLight(0xfff3e0, 2.6);
  sun.position.set(-5, 7, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -4.5; sc.right = 4.5; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 30;
  const lamp = new PointLight(0xffc27a, 0, 9, 1.5);
  scene.add(hemi, sun);

  // ---- storage rack (steel uprights, three shelves, no back panel)
  const unit = new Group();
  const pivot = new Group(); // placed and scaled by layout(); unit rotates inside it
  pivot.add(unit);
  scene.add(pivot);
  const W = 5.0, H = 4.7, D = 1.25, T = 0.07;
  const woodMat = std(0xd5ddd8, { roughness: 0.8 }); // shelf boards
  const backMat = std(0x33403b, { roughness: 0.45, metalness: 0.35 }); // steel frame
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) unit.add(mesh(rbox(0.1, H, 0.1, 0.02), backMat, x, 0, z));
  const shelfY = [-2.1, -0.52, 0.98];
  for (const y of shelfY) {
    unit.add(mesh(rbox(W - 0.06, T, D - 0.04, 0.02), woodMat, 0, y - T / 2, 0));
    unit.add(mesh(rbox(W + 0.1, 0.12, 0.035, 0.012), backMat, 0, y - 0.05, D / 2 + 0.03));
    unit.add(mesh(rbox(W + 0.1, 0.12, 0.035, 0.012), backMat, 0, y - 0.05, -D / 2 - 0.03, false));
  }
  for (const x of [-W / 2, W / 2]) unit.add(mesh(rbox(0.035, 0.1, D, 0.012), backMat, x, H / 2 - 0.12, 0, false));
  const [floorLow, floorMid, floorTop] = shelfY;

  // paper inventory on a clipboard, hung on the front-right upright
  {
    const clip = new Group();
    clip.add(mesh(rbox(0.66, 0.9, 0.03, 0.02), std(0x8a6a45, { roughness: 0.8 }), 0, 0, 0));
    clip.add(mesh(rbox(0.56, 0.74, 0.012, 0.004), std(0xfbfbf7, { roughness: 0.9 }), 0, -0.04, 0.022, false));
    clip.add(mesh(rbox(0.26, 0.07, 0.04, 0.012), backMat, 0, 0.4, 0.03, false));
    const ink = std(0x4d5a55, { roughness: 0.9 });
    const tick = std(0x0f5c4d, { roughness: 0.9 });
    for (let i = 0; i < 7; i++) {
      clip.add(mesh(new PlaneGeometry(0.3 - (i % 3) * 0.04, 0.022), ink, 0.04 - (i % 3) * 0.02, 0.22 - i * 0.085, 0.03, false));
      clip.add(mesh(new PlaneGeometry(0.04, 0.04), i < 5 ? tick : ink, -0.2, 0.22 - i * 0.085, 0.03, false));
    }
    clip.position.set(W / 2 + 0.44, 1.35, D / 2 + 0.03);
    clip.rotation.z = -0.04;
    unit.add(clip);
  }

  // ---- gear
  const items: Record<string, Group> = {};
  const addItem = (id: string, x: number, floor: number, build: (grp: Group) => void) => {
    const grp = new Group();
    grp.position.set(x, floor, 0);
    grp.userData.id = id;
    grp.userData.y0 = floor;
    build(grp);
    unit.add(grp);
    grp.userData.box = new Box3().setFromObject(grp); // unit is still unrotated here, so this is unit-local
    items[id] = grp;
  };
  const pine = std(0x0f5c4d, { roughness: 0.5 });
  const pineLight = std(0x2f9480, { roughness: 0.55 });
  const pineDark = std(0x1f6f5f, { roughness: 0.6 });
  const amber = std(0xf4d29c, { roughness: 0.5 });
  const white = std(0xffffff, { roughness: 0.6 });
  const dark = std(0x33403b, { roughness: 0.5, metalness: 0.2 });
  const grey = std(0xc9d1cc, { roughness: 0.5 });

  // bottom shelf: jerricans, a shrink-wrapped pack of bottled water, dog food
  addItem('jerrican', -1.5, floorLow, (grp) => {
    for (const x of [-0.5, 0, 0.5]) {
      const j = new Group();
      j.add(mesh(rbox(0.44, 0.86, 0.66, 0.1), pineLight, 0, 0.43, 0));
      j.add(mesh(rbox(0.3, 0.07, 0.18, 0.03), pineDark, -0.02, 0.89, 0.06));
      j.add(mesh(cyl(0.07, 0.1), amber, 0.1, 0.91, -0.2));
      j.add(mesh(rbox(0.3, 0.34, 0.02, 0.01), pineDark, 0, 0.42, 0.33, false));
      j.add(mesh(rbox(0.36, 0.03, 0.02, 0.008), pineDark, 0, 0.72, 0.33, false));
      j.position.x = x;
      grp.add(j);
    }
  });
  const waterMat = std(0x9fd6d2, { roughness: 0.12, opacity: 0.86 });
  addItem('water', 0.36, floorLow, (grp) => {
    for (const x of [-0.36, 0, 0.36]) for (const z of [-0.19, 0.19]) {
      const b = new Group();
      b.add(mesh(cyl(0.16, 0.6), waterMat, 0, 0.3, 0));
      b.add(mesh(cyl(0.16, 0.16, 0.07), waterMat, 0, 0.68, 0));
      b.add(mesh(cyl(0.075, 0.1), pine, 0, 0.81, 0));
      b.position.set(x, 0, z);
      grp.add(b);
    }
    grp.add(mesh(rbox(1.12, 0.3, 0.78, 0.06), std(0xffffff, { roughness: 0.25, opacity: 0.5 }), 0, 0.33, 0, false));
    grp.add(mesh(rbox(0.5, 0.16, 0.02, 0.008), white, 0, 0.33, 0.4, false));
  });
  addItem('dog', 1.78, floorLow, (grp) => {
    grp.add(mesh(rbox(0.86, 1.12, 0.44, 0.12), std(0xdcc9a6, { roughness: 0.95 }), 0, 0.56, 0));
    grp.add(mesh(rbox(0.8, 0.1, 0.06, 0.025), std(0xc4ae86, { roughness: 0.95 }), 0, 1.13, 0));
    const badge = mesh(cyl(0.24, 0.02, 0.24, 36), pine, 0, 0.62, 0.225, false);
    badge.rotation.x = Math.PI / 2;
    grp.add(badge);
    const paw = std(0xf4eed3, { roughness: 0.8 });
    const pad = (x: number, y: number, r: number) => { const p = mesh(new SphereGeometry(r, 14, 10), paw, x, y, 0.235, false); p.scale.z = 0.3; return p; };
    grp.add(pad(0, 0.58, 0.09), pad(-0.11, 0.7, 0.045), pad(0, 0.75, 0.045), pad(0.11, 0.7, 0.045));
    grp.rotation.y = -0.14;
  });

  // middle shelf: tins, sealed food buckets, stove and gas
  const tin = std(0xc9d1cc, { roughness: 0.32, metalness: 0.65 });
  const can = (x: number, y: number, z: number, label: number) => {
    const c = new Group();
    c.add(mesh(cyl(0.2, 0.36), tin, 0, 0.18, 0));
    c.add(mesh(cyl(0.204, 0.25), std(label, { roughness: 0.75 }), 0, 0.18, 0, false));
    c.position.set(x, y, z);
    return c;
  };
  addItem('cans', -1.82, floorMid, (grp) => {
    grp.add(can(-0.22, 0, 0.12, 0xf4d29c), can(0.22, 0, 0.1, 0x8fcfbe), can(0, 0.36, 0.11, 0xf4eed3), can(-0.22, 0, -0.32, 0xe7a98f), can(0.22, 0, -0.32, 0xf4eed3), can(0, 0.36, -0.32, 0x8fcfbe));
  });
  addItem('buckets', -0.42, floorMid, (grp) => {
    const body = std(0xf3f5f1, { roughness: 0.55 });
    for (const [x, y, z] of [[-0.36, 0, 0], [0.36, 0, 0]] as const) {
      const b = new Group();
      b.add(mesh(cyl(0.29, 0.66, 0.33), body, 0, 0.33, 0));
      b.add(mesh(cyl(0.345, 0.07), pine, 0, 0.695, 0));
      b.add(mesh(cyl(0.336, 0.03), body, 0, 0.6, 0, false));
      const handle = mesh(new TorusGeometry(0.34, 0.012, 6, 28, Math.PI), grey, 0, 0.56, 0, false);
      handle.rotation.x = Math.PI * 0.62;
      b.add(handle);
      b.add(mesh(rbox(0.3, 0.2, 0.02, 0.008), amber, 0, 0.3, 0.305, false));
      b.position.set(x, y, z);
      grp.add(b);
    }
  });
  addItem('stove', 1.34, floorMid, (grp) => {
    grp.add(mesh(rbox(0.9, 0.16, 0.62, 0.04), dark, -0.22, 0.08, 0));
    grp.add(mesh(cyl(0.2, 0.03, 0.2, 32), grey, -0.34, 0.175, 0));
    grp.add(mesh(cyl(0.11, 0.05, 0.11, 24), std(0x1c2622, { roughness: 0.4, metalness: 0.5 }), -0.34, 0.2, 0));
    for (let i = 0; i < 4; i++) {
      const arm = mesh(rbox(0.3, 0.025, 0.035, 0.008), grey, -0.34, 0.235, 0, false);
      arm.rotation.y = (i * Math.PI) / 4;
      grp.add(arm);
    }
    grp.add(mesh(cyl(0.035, 0.05, 0.035, 16), amber, 0.12, 0.185, 0.2));
    for (const [x, z] of [[0.52, 0.12], [0.86, -0.1]] as const) {
      grp.add(mesh(cyl(0.17, 0.3), amber, x, 0.15, z));
      grp.add(mesh(cyl(0.17, 0.05, 0.1), amber, x, 0.325, z));
      grp.add(mesh(cyl(0.05, 0.05), dark, x, 0.375, z));
      grp.add(mesh(cyl(0.173, 0.12), pine, x, 0.14, z, false));
    }
  });

  // top shelf: go-bag, first aid kit, crank radio and headlamp
  addItem('bag', -1.55, floorTop, (grp) => {
    const body = std(0x2b5a4d, { roughness: 0.9 });
    const pocket = std(0x1f463c, { roughness: 0.9 });
    const strap = std(0x16302a, { roughness: 0.85 });
    grp.add(mesh(rbox(1.0, 1.18, 0.56, 0.2), body, 0, 0.59, -0.04));
    grp.add(mesh(rbox(0.74, 0.5, 0.2, 0.09), pocket, 0, 0.36, 0.26));
    grp.add(mesh(rbox(0.82, 0.05, 0.03, 0.012), strap, 0, 0.78, 0.25, false));
    grp.add(mesh(rbox(0.1, 0.07, 0.04, 0.012), amber, 0, 0.78, 0.27, false));
    for (const x of [-0.3, 0.3]) grp.add(mesh(rbox(0.06, 0.62, 0.03, 0.012), strap, x, 0.84, 0.25, false));
    const handle = mesh(new TorusGeometry(0.13, 0.025, 8, 20, Math.PI), strap, 0, 1.17, -0.04, false);
    grp.add(handle);
    grp.add(mesh(cyl(0.085, 0.36), std(0x9fd6d2, { roughness: 0.2, opacity: 0.9 }), 0.56, 0.3, 0.0));
    grp.add(mesh(cyl(0.06, 0.06), pine, 0.56, 0.51, 0.0));
    grp.rotation.y = 0.1;
  });
  addItem('aid', 0.0, floorTop, (grp) => {
    const cross = std(0x13896f, { roughness: 0.6 });
    grp.add(mesh(rbox(0.96, 0.62, 0.44, 0.08), white, 0, 0.31, 0));
    grp.add(mesh(rbox(0.3, 0.09, 0.03, 0.012), cross, 0, 0.32, 0.22, false));
    grp.add(mesh(rbox(0.09, 0.3, 0.03, 0.012), cross, 0, 0.32, 0.22, false));
    grp.add(mesh(rbox(0.3, 0.06, 0.1, 0.025), grey, 0, 0.65, 0));
    for (const x of [-0.3, 0.3]) grp.add(mesh(rbox(0.1, 0.07, 0.03, 0.01), grey, x, 0.56, 0.22, false));
  });
  const glassMat = std(0xfff1d6, { roughness: 0.3, emissive: 0xffc878 });
  glassMat.emissiveIntensity = 0.12;
  addItem('radio', 1.52, floorTop, (grp) => {
    grp.add(mesh(rbox(0.78, 0.46, 0.26, 0.07), pineDark, -0.2, 0.23, 0));
    const grille = mesh(cyl(0.15, 0.02, 0.15, 28), dark, -0.38, 0.24, 0.13, false);
    grille.rotation.x = Math.PI / 2;
    const dial = mesh(cyl(0.07, 0.03, 0.07, 20), amber, 0.0, 0.3, 0.135, false);
    dial.rotation.x = Math.PI / 2;
    grp.add(grille, dial);
    grp.add(mesh(rbox(0.22, 0.03, 0.02, 0.006), amber, 0.0, 0.15, 0.135, false));
    const ant = mesh(cyl(0.012, 0.62, 0.008, 8), grey, -0.52, 0.72, -0.05, false);
    ant.rotation.z = 0.25;
    grp.add(ant);
    grp.add(mesh(rbox(0.05, 0.05, 0.16, 0.012), grey, 0.2, 0.26, 0.0));
    grp.add(mesh(cyl(0.035, 0.07, 0.035, 12), dark, 0.2, 0.33, 0.07));
    // headlamp
    const band = mesh(new TorusGeometry(0.2, 0.035, 8, 28), std(0x16302a, { roughness: 0.9 }), 0.62, 0.05, 0.02, false);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, 1.15, 1);
    grp.add(band);
    grp.add(mesh(rbox(0.2, 0.15, 0.12, 0.03), dark, 0.62, 0.11, 0.27));
    const lens = mesh(cyl(0.055, 0.03, 0.055, 20), glassMat, 0.62, 0.11, 0.335, false);
    lens.rotation.x = Math.PI / 2;
    grp.add(lens);
    lamp.position.set(0.62, 0.2, 0.75);
    grp.add(lamp);
  });

  unit.rotation.set(0.1, -0.36, 0);
  unit.position.x = -0.32; // the clipboard overhangs on the right
  const BW = 6.45, BH = 5.3; // on-screen bounds of the rotated unit, world units at scale 1

  // ---- scan markers and ghosts
  const accent = new Color(o.theme === 'dark' ? 0x6fcdb5 : 0x0f5c4d);
  const markMat = new MeshBasicMaterial({ color: accent });
  const ghostMat = new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.5, depthWrite: false });
  const beamMat = new MeshBasicMaterial({ color: 0x7fd1bc, transparent: true, opacity: 0.95, depthWrite: false });
  const marks: Record<string, Mesh> = {};
  const target = new Vector3();

  // ---- render loop (on demand, plus a slow sway while visible)
  type Tween = { t0: number; dur: number; fn: (k: number) => void; done?: () => void };
  const tweens: Tween[] = [];
  let raf = 0, visible = true, hoverId = '';
  const par = new Vector2(), parT = new Vector2();
  const tween = (dur: number, fn: (k: number) => void, done?: () => void, delay = 0) => {
    tweens.push({ t0: performance.now() + delay, dur, fn, done });
    invalidate();
  };
  const invalidate = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function frame(now: number) {
    raf = 0;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, Math.max(0, (now - tw.t0) / tw.dur));
      if (now >= tw.t0) tw.fn(k);
      if (k >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    par.lerp(parT, 0.08);
    const sway = o.still ? 0 : Math.sin(now / 2600) * 0.03;
    unit.rotation.y = -0.36 + par.x * 0.12 + sway;
    unit.rotation.x = 0.1 + par.y * 0.05;
    for (const id in items) {
      const it = items[id];
      const lift = (it.userData.hop ?? 0) + (id === hoverId && !marks[id] ? 0.05 : 0);
      it.position.y += (it.userData.y0 + lift - it.position.y) * 0.25;
    }
    renderer.render(scene, camera);
    if (!o.still && visible && !document.hidden) invalidate();
    else if (tweens.length) invalidate();
  }

  // ---- layout: fit the unit to the shelf zone, find the phone in world space
  function layout() {
    const r = o.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, r.width < 640 ? 1.75 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    const z = o.zone.getBoundingClientRect();
    const wpp = visH(0) / r.height;
    const s = Math.min((z.width * wpp) / BW, (z.height * wpp) / BH);
    pivot.scale.setScalar(s);
    pivot.position.set((z.left + z.width / 2 - r.left - r.width / 2) * wpp, -(z.top + z.height / 2 - r.top - r.height / 2) * wpp, 0);
    const p = o.phone.getBoundingClientRect();
    const tz = 1.2;
    const wppT = visH(tz) / r.height;
    target.set((p.left + p.width / 2 - r.left - r.width / 2) * wppT, -(p.top + p.height * 0.3 - r.top - r.height / 2) * wppT, tz);
    invalidate();
  }
  const ro = new ResizeObserver(layout);
  ro.observe(o.host);
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) invalidate(); }).observe(o.host);
  document.addEventListener('visibilitychange', invalidate);

  // ---- picking
  const ray = new Raycaster();
  const ndc = new Vector2();
  const pickables = Object.values(items);
  const pick = (ev: PointerEvent): string => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, true)[0];
    let n: Object3D | null = hit?.object ?? null;
    while (n && !n.userData.id) n = n.parent;
    return n?.userData.id ?? '';
  };
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    if (ev.pointerType === 'mouse') parT.set(((ev.clientX - r.left) / r.width - 0.5) * 2, ((ev.clientY - r.top) / r.height - 0.5) * 2);
    const id = pick(ev);
    if (id !== hoverId) { hoverId = id; canvas.style.cursor = id && !marks[id] ? 'pointer' : ''; }
    invalidate();
  });
  canvas.addEventListener('pointerleave', () => { parT.set(0, 0); hoverId = ''; canvas.style.cursor = ''; invalidate(); });
  canvas.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 10) return;
    const id = pick(ev);
    if (id) o.onPick(id);
  });

  // ---- theme
  const themes = {
    light: { hemiSky: 0xffffff, hemiGround: 0xd5ddd8, hemi: 1.7, sun: 0xfff1dc, sunI: 3.1, lamp: 0, glass: 0.12, wood: 0xdfe6e1, back: 0x33403b, accent: 0x0f5c4d },
    dark: { hemiSky: 0x9fc4ba, hemiGround: 0x0e1412, hemi: 0.5, sun: 0xa9d9cd, sunI: 0.55, lamp: 16, glass: 3, wood: 0x2f3b36, back: 0x55625c, accent: 0x6fcdb5 },
  };
  let cur = { ...themes[o.theme] };
  const cA = new Color(), cB = new Color();
  const mix = (a: number, b: number, k: number) => cA.set(a).lerp(cB.set(b), k).getHex();
  function applyTheme(v: typeof cur) {
    hemi.color.set(v.hemiSky); hemi.groundColor.set(v.hemiGround); hemi.intensity = v.hemi;
    sun.color.set(v.sun); sun.intensity = v.sunI;
    lamp.intensity = v.lamp; glassMat.emissiveIntensity = v.glass;
    woodMat.color.set(v.wood); backMat.color.set(v.back);
    accent.set(v.accent); markMat.color.copy(accent); ghostMat.color.copy(accent);
  }
  applyTheme(cur);

  layout();
  requestAnimationFrame(() => { (window as any).__sceneReady = true; });

  return {
    has: (id) => !!marks[id],
    setTheme(t) {
      const from = { ...cur }, to = themes[t];
      tween(800, (k) => {
        const e = ease(k);
        const v: any = {};
        for (const key in to) {
          const a = (from as any)[key], b = (to as any)[key];
          v[key] = a > 255 || b > 255 ? mix(a, b, e) : a + (b - a) * e;
        }
        cur = v;
        applyTheme(v);
      });
    },
    reset() {
      for (const id in marks) { const m = marks[id]; delete marks[id]; tween(250, (k) => m.scale.setScalar(1 - k), () => m.removeFromParent()); }
    },
    scan(id, onArrive) {
      const it = items[id];
      if (!it || marks[id]) { onArrive(); return; }
      const local: Box3 = it.userData.box;
      it.updateWorldMatrix(true, true);
      const size = local.getSize(new Vector3());

      // marker (reserves the id straight away)
      const mark = new Mesh(new SphereGeometry(0.085, 20, 14), markMat);
      mark.position.set((local.min.x + local.max.x) / 2, local.max.y + 0.2, (local.min.z + local.max.z) / 2);
      mark.scale.setScalar(0.0001);
      unit.add(mark);
      marks[id] = mark;

      // hop + scan beam
      tween(460, (k) => { it.userData.hop = Math.sin(Math.PI * k) * 0.12; }, () => { it.userData.hop = 0; });
      const beam = new Mesh(new PlaneGeometry(size.x + 0.24, 0.035), beamMat);
      beam.position.set((local.min.x + local.max.x) / 2, local.min.y, local.max.z + 0.04);
      unit.add(beam);
      tween(460, (k) => { beam.position.y = local.min.y + size.y * ease(k); }, () => { beam.removeFromParent(); beam.geometry.dispose(); });

      // ghost copy flies to the phone
      tween(1, () => {}, () => {
        const ghost = it.clone(true);
        ghost.traverse((n) => { if ((n as Mesh).isMesh) { (n as Mesh).material = ghostMat; n.castShadow = false; n.receiveShadow = false; } if ((n as any).isLight) n.visible = false; });
        const p0 = new Vector3(), s0 = new Vector3();
        it.matrixWorld.decompose(p0, ghost.quaternion, s0);
        ghost.position.copy(p0);
        ghost.scale.copy(s0);
        scene.add(ghost);
        const p2 = target.clone();
        const p1 = p0.clone().lerp(p2, 0.45).add(new Vector3(0, 0.9 * pivot.scale.x, 2.2));
        const a = new Vector3(), b = new Vector3();
        ghostMat.opacity = 0.5;
        tween(900, (k) => {
          const e = ease(k);
          a.copy(p0).lerp(p1, e);
          b.copy(p1).lerp(p2, e);
          ghost.position.copy(a.lerp(b, e));
          ghost.scale.copy(s0).multiplyScalar(1 - 0.8 * e);
          ghost.rotation.y += 0.02;
          ghostMat.opacity = 0.5 * (1 - Math.max(0, (k - 0.8) / 0.2));
        }, () => { ghost.removeFromParent(); onArrive(); });
        tween(420, (k) => mark.scale.setScalar(Math.max(0.0001, back(easeOut(k)))), undefined, 200);
      }, 300);
    },
  };
}
