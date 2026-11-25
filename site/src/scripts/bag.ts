// The hero go-bag: a procedural three.js backpack the visitor can turn, open and unpack.
// No external models or textures: panels are lofted from cross-sections, straps are ribbons swept
// along curves, and the fabric weave, stitching and zip teeth are small canvas textures drawn here.
// Loaded lazily by site.ts, never under prefers-reduced-motion.
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry,
  DirectionalLight, BackSide, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PointLight,
  Quaternion, Raycaster, RepeatWrapping, Scene, ShadowMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Theme = 'light' | 'dark';
export type PocketId = 'lid' | 'main' | 'front' | 'left' | 'right';
export type ViewCmd = 'left' | 'right' | 'in' | 'out' | 'reset';
export interface BagOptions {
  host: HTMLElement; // .hero-visual, the canvas covers it
  zone: HTMLElement; // where the bag sits
  phone: HTMLElement; // where logged items fly to
  theme: Theme;
  label: string;
  still?: boolean; // poster capture: fixed pose, no motion
  pose?: PocketId | null; // poster capture: which pocket is open
  onPocket(id: PocketId): void; // a pocket was tapped on the bag
  onItem(id: string): void; // an item was tapped
}
export interface BagApi {
  open(id: PocketId | null): void;
  select(id: string | null): void;
  log(id: string, onArrive: () => void): void;
  reset(): void;
  setTheme(t: Theme): void;
  view(cmd: ViewCmd): void;
  scroll(p: number): void;
}

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

// ---------------------------------------------------------------- geometry helpers

/** One cross-section of a soft panel: a superellipse, wider than deep, with a separate front and back depth. */
interface Ring { y: number; w: number; f: number; b: number; n?: number; z?: number }
const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

/** A shape lofted through rings stacked on Y. Angle t: 0 is +x, PI/2 is the front (+z), PI is -x. */
class Loft {
  constructor(public r: Ring[]) {}
  sec(u: number): Required<Ring> {
    const m = this.r.length - 1, i = clamp(Math.floor(u), 0, m - 1), t = u - i;
    const g = (k: number) => this.r[clamp(k, 0, m)];
    const p = (key: keyof Ring, def: number) => cr(g(i - 1)[key] ?? def, g(i)[key] ?? def, g(i + 1)[key] ?? def, g(i + 2)[key] ?? def, t);
    return { y: p('y', 0), w: Math.max(0.001, p('w', 0)), f: Math.max(0.001, p('f', 0)), b: Math.max(0.001, p('b', 0)), n: p('n', 3.2), z: p('z', 0) };
  }
  uOf(y: number) {
    let a = 0, b = this.r.length - 1;
    for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (this.sec(m).y < y) a = m; else b = m; }
    return (a + b) / 2;
  }
  static pt(s: Required<Ring>, t: number, off: number, out: Vector3) {
    const c = Math.cos(t), sn = Math.sin(t), e = 2 / s.n;
    const d = (sn >= 0 ? s.f : s.b) + off;
    return out.set((s.w + off) * Math.sign(c) * Math.pow(Math.abs(c), e), s.y, s.z + d * Math.sign(sn) * Math.pow(Math.abs(sn), e));
  }
  at(y: number, t: number, off = 0) { return Loft.pt(this.sec(this.uOf(y)), t, off, V()); }
  nrm(y: number, t: number) {
    const s = this.sec(this.uOf(y)), c = Math.cos(t), sn = Math.sin(t), e = 2 - 2 / s.n;
    return V(Math.sign(c) * Math.pow(Math.abs(c), e) / s.w, 0, Math.sign(sn) * Math.pow(Math.abs(sn), e) / (sn >= 0 ? s.f : s.b)).normalize();
  }
  /** Angle on the front half where the surface is at a given x. */
  tx(y: number, x: number) { const s = this.sec(this.uOf(y)); return Math.acos(Math.sign(x) * Math.pow(Math.min(1, Math.abs(x) / s.w), s.n / 2)); }
  ring(y: number, off: number, t0 = 0, t1 = TAU, n = 40) {
    const s = this.sec(this.uOf(y)), pts: Vector3[] = [], nrm: Vector3[] = [];
    const steps = t1 - t0 >= TAU - 1e-6 ? n - 1 : n;
    for (let i = 0; i <= steps; i++) { const t = t0 + ((t1 - t0) * i) / n; pts.push(Loft.pt(s, t, off, V())); nrm.push(this.nrm(y, t)); }
    return { pts, nrm };
  }
  geo(seg = 56, top = false, bottom = false, sub = 5): BufferGeometry {
    const rows = (this.r.length - 1) * sub + 1, cols = seg + 1;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const p = V(), q = V();
    for (let i = 0; i < rows; i++) {
      const s = this.sec(i / sub);
      let len = 0;
      for (let j = 0; j < cols; j++) {
        Loft.pt(s, -Math.PI / 2 + (j / seg) * TAU, 0, p);
        if (j) len += p.distanceTo(q);
        q.copy(p);
        pos.push(p.x, p.y, p.z);
        uv.push(len, s.y);
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new BufferGeometry();
    const capAt = (row: number, up: boolean) => {
      const base = pos.length / 3, s = this.sec(row / sub);
      pos.push(0, s.y, s.z + (s.f - s.b) / 2); uv.push(0, 0);
      for (let j = 0; j < cols; j++) { const o = (row * cols + j) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); uv.push(pos[o], pos[o + 2]); }
      for (let j = 0; j < seg; j++) { const a = base + 1 + j, b = a + 1; if (up) idx.push(base, b, a); else idx.push(base, a, b); }
    };
    if (top) capAt(rows - 1, true);
    if (bottom) capAt(0, false);
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.getAttribute('normal') as BufferAttribute; // weld the seam at the back
    for (let i = 0; i < rows; i++) {
      const a = i * cols, b = a + seg;
      const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
      nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  }
}

/** A flat strap swept along a curve. `nrm` is the face normal: one vector, or one per point. */
function ribbon(pts: Vector3[], nrm: Vector3[] | Vector3, w: number, th: number, n = 20): BufferGeometry {
  const curve = new CatmullRomCurve3(pts, false, 'centripetal');
  const ncurve = Array.isArray(nrm) ? new CatmullRomCurve3(nrm, false, 'centripetal') : null;
  const len = curve.getLength();
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const P = V(), T = V(), N = V(), B = V(), a = V(), b = V(), at = V(), bt = V();
  const put = (p: Vector3, m: Vector3, s: number, u: number, v: number) => { pos.push(p.x, p.y, p.z); nor.push(m.x * s, m.y * s, m.z * s); uv.push(u, v); };
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = u * len;
    curve.getPointAt(u, P); curve.getTangentAt(u, T);
    if (ncurve) ncurve.getPoint(u, N); else N.copy(nrm as Vector3);
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N).normalize();
    a.copy(P).addScaledVector(B, -w / 2); b.copy(P).addScaledVector(B, w / 2);
    at.copy(a).addScaledVector(N, th); bt.copy(b).addScaledVector(N, th);
    put(at, N, 1, 0, v); put(bt, N, 1, w, v); put(a, N, -1, 0, v); put(b, N, -1, w, v);
    put(a, B, -1, 0, v); put(at, B, -1, th, v); put(b, B, 1, 0, v); put(bt, B, 1, th, v);
  }
  for (let i = 0; i < n; i++) {
    const o = i * 8, q = o + 8;
    idx.push(o, o + 1, q, o + 1, q + 1, q); // top
    idx.push(o + 2, q + 2, o + 3, o + 3, q + 2, q + 3); // underside
    idx.push(o + 4, o + 5, q + 4, o + 5, q + 5, q + 4); // edge
    idx.push(o + 6, q + 6, o + 7, o + 7, q + 6, q + 7); // edge
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A round cord along a curve; u runs with its length so dashed textures keep their scale. */
function tube(pts: Vector3[], r: number, closed = false, seg = 48, radial = 6) {
  const curve = new CatmullRomCurve3(pts, closed, 'centripetal');
  const g = new TubeGeometry(curve, seg, r, radial, closed);
  const uv = g.getAttribute('uv') as BufferAttribute, len = curve.getLength();
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len);
  return { g, curve, len };
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, rx = 1, ry = 1) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

const rbox = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
const cyl = (r: number, h: number, r2 = r, seg = 24) => new CylinderGeometry(r2, r, h, seg);
function mesh(geo: BufferGeometry, mat: any, x = 0, y = 0, z = 0, shadow = true) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
const std = (color: number, roughness = 0.7, metalness = 0, extra: Record<string, unknown> = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...extra });

// ---------------------------------------------------------------- the scene

export function createBag(o: BagOptions): BagApi | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', o.label);
  o.host.appendChild(canvas);

  const scene = new Scene();
  const FOV = 24, CAM_Z = 17;
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);
  const visH = (z: number) => 2 * (CAM_Z - z) * Math.tan((FOV * Math.PI) / 360);

  // lights: a warm key, a cool rim from behind, soft sky fill
  const hemi = new HemisphereLight(0xffffff, 0xd5ddd8, 1.6);
  const sun = new DirectionalLight(0xfff1dc, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  const sc = sun.shadow.camera;
  sc.left = -4; sc.right = 4; sc.top = 4.5; sc.bottom = -3.5; sc.near = 1; sc.far = 34;
  const rim = new DirectionalLight(0xbfe9dc, 1.1);
  scene.add(hemi, sun, sun.target, rim, rim.target);

  // pivot is placed and scaled by layout(); tilt carries the pitch, turn the yaw
  const pivot = new Group(), tilt = new Group(), turn = new Group(), bag = new Group();
  // Framing: the closed bag fills its zone; opening a pocket pulls back to make room for the gear floating around it.
  const FRAME = { closed: { w: 2.88, h: 3.5, base: -1.5 }, open: { w: 3.7, h: 4.5, base: -1.95 } };
  bag.position.y = FRAME.closed.base;
  turn.add(bag); tilt.add(turn); pivot.add(tilt); scene.add(pivot);
  const groundMat = new ShadowMaterial({ opacity: 0.2 });
  const ground = new Mesh(new PlaneGeometry(9, 9), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = FRAME.closed.base - 0.002;
  ground.receiveShadow = true;
  tilt.add(ground);

  // ---- textures drawn here
  const weave = canvasTex(64, 64, (c) => {
    c.fillStyle = '#7f7f7f'; c.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) for (let x = 0; x < 64; x += 2) {
      const v = (x / 2 + y / 2) % 2 ? 116 : 138;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 2, 2);
    }
    c.fillStyle = '#a6a6a6'; // ripstop grid
    for (let i = 0; i < 64; i += 32) { c.fillRect(i, 0, 2, 64); c.fillRect(0, i, 64, 2); }
  }, 12, 12);
  const rib = canvasTex(8, 16, (c) => {
    c.fillStyle = '#6a6a6a'; c.fillRect(0, 0, 8, 16);
    c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, 8, 5); c.fillRect(0, 8, 8, 5);
  }, 14, 34);
  const dash = canvasTex(32, 4, (c) => { c.clearRect(0, 0, 32, 4); c.fillStyle = '#fff'; c.fillRect(0, 0, 20, 4); }, 26, 1);
  const teeth = canvasTex(16, 4, (c) => { c.fillStyle = '#39423e'; c.fillRect(0, 0, 16, 4); c.fillStyle = '#c9d1cc'; c.fillRect(0, 0, 9, 4); }, 44, 1);

  // ---- materials
  const fabric = (color: number, sheen = 0x9fd9c8) => new MeshPhysicalMaterial({
    color, roughness: 0.86, metalness: 0, bumpMap: weave, bumpScale: 1.0, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new Color(sheen),
    emissive: new Color(0x6fcdb5), emissiveIntensity: 0,
  });
  const C = { body: 0x285446, panel: 0x1f443a, base: 0x172e28, strap: 0x13211d, lining: 0x0b1210, amber: 0xe7b25c };
  const fabBody = fabric(C.body), fabBase = fabric(C.base, 0x53786c), fabCollar = fabric(0x3d7566);
  const fabLid = fabric(C.panel), fabLidTop = fabric(C.panel), fabDoor = fabric(C.panel), fabL = fabric(C.panel), fabR = fabric(C.panel);
  const padMat = std(0x26332f, 0.95, 0, { bumpMap: weave, bumpScale: 1.4 });
  const webMat = std(C.strap, 0.78, 0, { bumpMap: rib, bumpScale: 0.9 });
  const plastic = std(0x0d1412, 0.34, 0.05);
  const metal = std(0xb7c0bb, 0.32, 0.75);
  const amber = std(C.amber, 0.55);
  const cord = std(C.amber, 0.7, 0, { bumpMap: rib, bumpScale: 0.6 });
  const lining = std(C.lining, 1);
  const inside = std(0x8ea69b, 0.95, 0, { side: BackSide, bumpMap: weave, bumpScale: 0.3 }); // pale lining, seen when a panel swings open
  const shell = (parent: Object3D, geo: BufferGeometry, mat: any) => { parent.add(mesh(geo, mat)); const m = mesh(geo, inside, 0, 0, 0, false); m.scale.setScalar(0.995); parent.add(m); };
  const gusset = std(0x1b3a32, 0.95, 0, { side: DoubleSide });
  const stitchMat = std(0x8fbfb1, 0.9, 0, { alphaMap: dash, alphaTest: 0.5, transparent: false });
  const zipTape = std(0x111a17, 0.9);
  const zipTeeth = std(0xffffff, 0.4, 0.5, { map: teeth });
  const hl: Record<PocketId, MeshPhysicalMaterial[]> = { lid: [fabLidTop], main: [fabLid, fabCollar], front: [fabDoor], left: [fabL], right: [fabR] };

  const stitch = (parent: Object3D, pts: Vector3[], closed = false, seg = 64) => parent.add(mesh(tube(pts, 0.0075, closed, seg, 5).g, stitchMat, 0, 0, 0, false));
  const piping = (parent: Object3D, pts: Vector3[], r: number, mat: any, closed = false, seg = 64) => parent.add(mesh(tube(pts, r, closed, seg, 6).g, mat));

  /** Side-release buckle: the socket stays put, the clip travels with its strap. */
  const buckle = (k = 1) => {
    const socket = new Group(), clip = new Group();
    socket.add(mesh(rbox(0.17 * k, 0.12 * k, 0.05 * k, 0.02), plastic));
    socket.add(mesh(rbox(0.11 * k, 0.03 * k, 0.052 * k, 0.01), std(0x05090a, 0.6), 0, 0.025 * k, 0.002, false));
    clip.add(mesh(rbox(0.16 * k, 0.07 * k, 0.045 * k, 0.018), plastic, 0, 0.04 * k, 0));
    for (const x of [-0.055, 0.055]) clip.add(mesh(rbox(0.028 * k, 0.09 * k, 0.03 * k, 0.01), plastic, x * k, -0.03 * k, 0, false));
    clip.add(mesh(rbox(0.04 * k, 0.1 * k, 0.03 * k, 0.01), plastic, 0, -0.03 * k, 0, false));
    return { socket, clip };
  };
  /** Ladder-lock adjuster. */
  const ladder = (k = 1) => {
    const g = new Group();
    g.add(mesh(rbox(0.13 * k, 0.025 * k, 0.03 * k, 0.008), plastic, 0, 0.04 * k, 0), mesh(rbox(0.13 * k, 0.025 * k, 0.03 * k, 0.008), plastic, 0, -0.04 * k, 0));
    for (const x of [-0.055, 0.055]) g.add(mesh(rbox(0.022 * k, 0.1 * k, 0.03 * k, 0.008), plastic, x * k, 0, 0));
    g.add(mesh(rbox(0.11 * k, 0.02 * k, 0.04 * k, 0.008), plastic, 0, 0, 0.008 * k));
    return g;
  };
  /** A zip along a curve on a panel: tape, teeth, a slider that travels, and the gap it leaves behind. */
  const zip = (parent: Object3D, pts: Vector3[], nrm: Vector3[]) => {
    const lifted = pts.map((p, i) => p.clone().addScaledVector(nrm[i], 0.012));
    parent.add(mesh(ribbon(pts, nrm, 0.085, 0.008, 40), zipTape, 0, 0, 0, false));
    const t = tube(lifted, 0.016, false, 60, 6);
    parent.add(mesh(t.g, zipTeeth, 0, 0, 0, false));
    const gapGeo = tube(lifted, 0.021, false, 60, 6).g;
    const gap = mesh(gapGeo, lining, 0, 0, 0, false);
    gapGeo.setDrawRange(0, 0);
    parent.add(gap);
    const ncurve = new CatmullRomCurve3(nrm, false, 'centripetal');
    const pull = new Group();
    pull.add(mesh(rbox(0.075, 0.05, 0.04, 0.012), metal, 0, 0, 0.012));
    pull.add(mesh(new TorusGeometry(0.026, 0.008, 6, 14), metal, 0, -0.04, 0.02, false));
    pull.add(mesh(rbox(0.036, 0.13, 0.016, 0.008), amber, 0, -0.12, 0.022));
    parent.add(pull);
    const P = V(), N = V(), X = V(), Y = V(), m = new Matrix4();
    return (s: number) => {
      const u = 0.04 + 0.92 * clamp(s, 0, 1);
      t.curve.getPointAt(u, P);
      ncurve.getPoint(u, N).normalize();
      Y.set(0, 1, 0).addScaledVector(N, -N.y).normalize();
      X.crossVectors(Y, N);
      pull.quaternion.setFromRotationMatrix(m.makeBasis(X, Y, N));
      pull.position.copy(P).addScaledVector(N, 0.012);
      gapGeo.setDrawRange(0, Math.floor(60 * clamp(s, 0, 1)) * 36);
    };
  };

  // ---- body: a tapered shell with a flat back, a darker reinforced base and a drawcord throat
  const BODY = new Loft([
    { y: 0.0, w: 0.8, f: 0.46, b: 0.36, n: 3.6 },
    { y: 0.07, w: 0.96, f: 0.6, b: 0.43, n: 3.6 },
    { y: 0.45, w: 1.03, f: 0.67, b: 0.45, n: 3.4 },
    { y: 1.2, w: 1.02, f: 0.67, b: 0.45, n: 3.2 },
    { y: 1.9, w: 0.97, f: 0.63, b: 0.44, n: 3.1 },
    { y: 2.32, w: 0.9, f: 0.57, b: 0.42, n: 3.0 },
    { y: 2.54, w: 0.83, f: 0.5, b: 0.4, n: 3.0 },
  ]);
  const body = mesh(BODY.geo(64, false, true), fabBody);
  body.userData.pocket = 'main';
  bag.add(body);
  const grow = (r: Ring, d: number): Ring => ({ ...r, w: r.w + d, f: r.f + d, b: r.b + d });
  const baseLoft = new Loft([grow(BODY.r[0], 0.014), grow(BODY.r[1], 0.014), grow(BODY.r[2], 0.014), { ...grow(BODY.r[2], 0.014), y: 0.56 }]);
  bag.add(mesh(baseLoft.geo(64, false, true, 4), fabBase));
  stitch(bag, BODY.ring(0.6, 0.006).pts, true, 120);
  stitch(bag, BODY.ring(2.26, 0.006).pts, true, 120);

  const throat = new Group();
  throat.userData.pocket = 'main';
  const THROAT = new Loft([
    { y: 2.46, w: 0.82, f: 0.5, b: 0.39, n: 3 }, { y: 2.52, w: 0.77, f: 0.46, b: 0.37, n: 2.8 }, { y: 2.575, w: 0.72, f: 0.425, b: 0.35, n: 2.6 },
  ]);
  throat.add(mesh(THROAT.geo(48, false, false, 3), fabCollar));
  throat.add(mesh(new Loft([{ y: 2.53, w: 0.69, f: 0.4, b: 0.33, n: 2.6 }, { y: 2.535, w: 0.69, f: 0.4, b: 0.33, n: 2.6 }]).geo(40, true, false, 1), lining, 0, 0, 0, false));
  piping(throat, THROAT.ring(2.545, 0.012).pts, 0.014, cord, true, 80);
  { // cord lock and the two cord ends
    const p = THROAT.at(2.545, Math.PI / 2, 0.03);
    throat.add(mesh(rbox(0.07, 0.07, 0.05, 0.018), plastic, p.x, p.y, p.z));
    for (const s of [-1, 1]) piping(throat, [p.clone(), V(s * 0.05, 2.44, p.z + 0.09), V(s * 0.1, 2.32, p.z + 0.12)], 0.012, cord, false, 10);
  }
  bag.add(throat);

  // ---- back: padding, shoulder straps, sternum strap
  for (const x of [-0.27, 0.27]) bag.add(mesh(rbox(0.4, 1.5, 0.08, 0.04), padMat, x, 1.45, -0.455));
  bag.add(mesh(rbox(0.98, 0.42, 0.09, 0.045), padMat, 0, 0.4, -0.45));
  for (const s of [-1, 1]) {
    const pad = [V(s * 0.24, 2.3, -0.42), V(s * 0.33, 2.22, -0.6), V(s * 0.45, 1.65, -0.74), V(s * 0.55, 1.05, -0.72), V(s * 0.66, 0.66, -0.6)];
    const padN = [V(0, 0.6, -1), V(s * 0.1, 0.3, -1), V(s * 0.25, 0, -1), V(s * 0.3, -0.1, -1), V(s * 0.4, -0.3, -1)];
    bag.add(mesh(ribbon(pad, padN, 0.27, 0.07, 28), padMat));
    bag.add(mesh(ribbon(pad.map((p, i) => p.clone().addScaledVector(padN[i].clone().normalize(), 0.07)), padN, 0.07, 0.012, 28), webMat, 0, 0, 0, false));
    bag.add(mesh(ribbon([V(s * 0.66, 0.68, -0.6), V(s * 0.78, 0.44, -0.52), V(s * 0.9, 0.24, -0.34)], V(s * 0.5, -0.2, -1), 0.085, 0.012, 12), webMat));
    const ll = ladder(1);
    ll.position.set(s * 0.665, 0.66, -0.63);
    ll.rotation.set(-0.5, s * -0.4, 0);
    bag.add(ll);
  }
  bag.add(mesh(ribbon([V(-0.47, 1.7, -0.8), V(0, 1.7, -0.86), V(0.47, 1.7, -0.8)], V(0, 0, -1), 0.06, 0.012, 12), webMat));
  { const b = buckle(0.7); b.socket.rotation.z = Math.PI / 2; b.socket.position.set(0, 1.7, -0.88); bag.add(b.socket); }

  // ---- compression straps on the sides
  for (const s of [-1, 1]) {
    const c = s > 0 ? 0 : Math.PI;
    const r = BODY.ring(1.66, 0.012, c - 0.62, c + 0.62, 16);
    bag.add(mesh(ribbon(r.pts, r.nrm, 0.07, 0.012, 24), webMat));
    const ll = ladder(0.9), p = BODY.at(1.66, c + s * 0.3, 0.03), n = BODY.nrm(1.66, c + s * 0.3);
    ll.position.copy(p);
    ll.lookAt(p.clone().add(n));
    ll.rotateZ(Math.PI / 2);
    bag.add(ll);
  }

  // ---- lid: a skirt that buckles down over the throat, and a zipped top pocket hinged at the back
  const LID_AT = V(0, 2.44, -0.4);
  const lid = new Group();
  lid.position.copy(LID_AT);
  lid.userData.pocket = 'main';
  bag.add(lid);
  const LIDS = new Loft([
    { y: -0.13, w: 0.925, f: 0.6, b: 0.435, n: 3, z: 0.4 }, { y: 0.02, w: 0.95, f: 0.62, b: 0.44, n: 3, z: 0.4 }, { y: 0.17, w: 0.93, f: 0.605, b: 0.435, n: 3, z: 0.4 },
  ]);
  const LIDT = new Loft([
    { y: 0.17, w: 0.93, f: 0.605, b: 0.435, n: 3, z: 0.4 }, { y: 0.3, w: 0.86, f: 0.55, b: 0.41, n: 2.9, z: 0.4 }, { y: 0.4, w: 0.7, f: 0.43, b: 0.34, n: 2.6, z: 0.4 },
    { y: 0.455, w: 0.44, f: 0.26, b: 0.22, n: 2.3, z: 0.4 }, { y: 0.475, w: 0.08, f: 0.05, b: 0.05, n: 2, z: 0.4 },
  ]);
  shell(lid, LIDS.geo(64, false, false, 4), fabLid);
  lid.add(mesh(new Loft([{ y: 0.165, w: 0.9, f: 0.58, b: 0.42, n: 3, z: 0.4 }, { y: 0.17, w: 0.9, f: 0.58, b: 0.42, n: 3, z: 0.4 }]).geo(48, true, true, 1), lining, 0, 0, 0, false));
  piping(lid, LIDS.ring(-0.13, 0.004).pts, 0.02, webMat, true, 96);
  stitch(lid, LIDS.ring(-0.07, 0.006).pts, true, 110);
  const lidTop = new Group();
  const LT_AT = V(0, 0.17, -0.02);
  lidTop.position.copy(LT_AT);
  lidTop.userData.pocket = 'lid';
  lid.add(lidTop);
  const lidTopIn = new Group();
  lidTopIn.position.copy(LT_AT).negate();
  lidTop.add(lidTopIn);
  shell(lidTopIn, LIDT.geo(64, true, false, 5), fabLidTop);
  stitch(lidTopIn, LIDT.ring(0.26, 0.006).pts, true, 110);
  lidTopIn.add(mesh(ribbon([V(-0.13, 0.43, 0.12), V(0, 0.58, 0.1), V(0.13, 0.43, 0.12)], [V(-0.8, 0.5, 0), V(0, 1, 0), V(0.8, 0.5, 0)], 0.075, 0.012, 14), webMat)); // haul loop
  const lidArc = LIDS.ring(0.168, 0.008, 0.07 * Math.PI, 0.93 * Math.PI, 30);
  const lidZip = zip(lid, lidArc.pts.reverse(), lidArc.nrm.reverse());

  // lid straps: sewn to the skirt, hanging to buckles on the front of the body
  const dangles: Group[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.42, tl = LIDS.tx(0, x);
    const ys = [0.11, 0.0, -0.13];
    lid.add(mesh(ribbon(ys.map((y) => LIDS.at(y, tl, 0.01)), ys.map((y) => LIDS.nrm(y, tl)), 0.09, 0.012, 8), webMat));
    const d = new Group();
    d.position.copy(LIDS.at(-0.13, tl, 0.012));
    lid.add(d);
    const tb = BODY.tx(1.95, x);
    const sock = BODY.at(1.95, tb, 0.036), nb = BODY.nrm(1.95, tb);
    const end = sock.clone().add(V(0, 0.07, 0)).sub(LID_AT).sub(d.position);
    d.add(mesh(ribbon([V(), end.clone().multiplyScalar(0.5).add(V(0, 0, 0.012)), end], LIDS.nrm(-0.13, tl), 0.09, 0.012, 8), webMat));
    const b = buckle(1);
    b.clip.position.copy(end).add(V(0, -0.035, 0.012));
    d.add(b.clip);
    b.socket.position.copy(sock);
    b.socket.lookAt(sock.clone().add(nb));
    bag.add(b.socket);
    const stubY = [1.9, 1.76, 1.6];
    bag.add(mesh(ribbon(stubY.map((y) => BODY.at(y, BODY.tx(y, x), 0.008)), stubY.map((y) => BODY.nrm(y, BODY.tx(y, x))), 0.09, 0.012, 8), webMat));
    dangles.push(d);
  }

  // ---- front pocket: a bellows panel hinged at the bottom, closed by an arched zip, laced with shock cord
  const FRONT_AT = V(0, 0.3, 0.66);
  const FP = new Loft([
    { y: 0.0, w: 0.6, f: 0.1, b: 0.09, n: 4 }, { y: 0.07, w: 0.7, f: 0.22, b: 0.09, n: 4 }, { y: 0.5, w: 0.73, f: 0.275, b: 0.09, n: 3.6 },
    { y: 0.95, w: 0.71, f: 0.255, b: 0.09, n: 3.6 }, { y: 1.18, w: 0.65, f: 0.19, b: 0.09, n: 3.4 }, { y: 1.27, w: 0.5, f: 0.07, b: 0.09, n: 3 },
  ]);
  const frontBack = mesh(new Loft(FP.r.map((r) => ({ ...r, w: r.w * 0.96, f: r.f * 0.22, b: 0.07 }))).geo(40, true, false, 3), lining, 0, 0, 0, false);
  frontBack.position.copy(FRONT_AT);
  bag.add(frontBack);
  const door = new Group();
  door.position.copy(FRONT_AT);
  door.userData.pocket = 'front';
  bag.add(door);
  shell(door, FP.geo(56, true, false, 5), fabDoor);
  const fpArc = (s: number) => {
    const t = Math.PI * (0.81 - 0.62 * s), y = 0.76 + 0.38 * Math.pow(Math.sin(Math.PI * s), 0.75);
    return { p: FP.at(y, t, 0.006), n: FP.nrm(y, t) };
  };
  const fpPts = Array.from({ length: 21 }, (_, i) => fpArc(i / 20));
  const frontZip = zip(door, fpPts.map((a) => a.p), fpPts.map((a) => a.n));
  stitch(door, Array.from({ length: 21 }, (_, i) => { const a = fpArc(i / 20); return a.p.clone().addScaledVector(a.n, 0.002).add(V(0, -0.075, 0)); }), false, 60);
  stitch(door, FP.ring(0.1, 0.006, 0.1 * Math.PI, 0.9 * Math.PI, 20).pts, false, 40);
  { // shock cord, laced through webbing tabs
    const zz: Vector3[] = [], ys = [0.66, 0.52, 0.38, 0.24];
    ys.forEach((y, i) => {
      const x = (i % 2 ? 1 : -1) * 0.4, t = FP.tx(y, x), p = FP.at(y, t, 0.03), n = FP.nrm(y, t);
      zz.push(p);
      const tab = mesh(rbox(0.1, 0.05, 0.02, 0.008), webMat, 0, 0, 0);
      tab.position.copy(FP.at(y, t, 0.012));
      tab.lookAt(tab.position.clone().add(n));
      door.add(tab);
    });
    const path: Vector3[] = [];
    for (let i = 0; i < zz.length - 1; i++) for (let k = 0; k < 6; k++) {
      const u = k / 6, x = zz[i].x + (zz[i + 1].x - zz[i].x) * u, y = zz[i].y + (zz[i + 1].y - zz[i].y) * u;
      path.push(FP.at(y, FP.tx(y, x), 0.03));
    }
    path.push(zz[zz.length - 1]);
    piping(door, path, 0.013, cord, false, 70);
    const end = zz[zz.length - 1];
    door.add(mesh(rbox(0.06, 0.07, 0.045, 0.015), plastic, end.x - 0.02, end.y - 0.06, end.z + 0.005));
  }
  { // woven label: the app mark
    const p = FP.at(0.9, Math.PI / 2, 0.004);
    const patch = new Group();
    patch.position.copy(p);
    patch.add(mesh(rbox(0.25, 0.25, 0.016, 0.05), std(0x0f5c4d, 0.6), 0, 0, 0, false));
    const k = 0.25 / 64, at = (x: number, y: number, w: number, h: number, col: number) => patch.add(mesh(rbox(w * k, h * k, 0.012, 0.004), std(col, 0.6), (x + w / 2 - 32) * k, (32 - y - h / 2) * k, 0.006, false));
    at(15, 15, 9, 15, 0x9fe0cd); at(27.5, 19, 9, 11, 0xffffff); at(40, 12, 9, 18, 0xf4d29c); at(11, 32, 42, 4, 0xffffff);
    at(15, 41, 15, 9, 0xffffff); at(34, 38, 15, 12, 0x9fe0cd); at(11, 52, 42, 4, 0xffffff);
    door.add(patch);
  }
  const gussets = [-1, 1].map((s) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([s * 0.56, 0.04, -0.02, s * 0.58, 1.08, -0.03, s * 0.58, 1.08, -0.03], 3));
    g.setAttribute('normal', new Float32BufferAttribute([s, 0, 0, s, 0, 0, s, 0, 0], 3));
    const m = mesh(g, gusset, 0, 0, 0, false);
    m.position.copy(FRONT_AT);
    m.frustumCulled = false;
    bag.add(m);
    return { g, s };
  });

  // ---- side pockets: a bellows pouch with a buckled flap
  const SP = new Loft([
    { y: 0.0, w: 0.3, f: 0.06, b: 0.1, n: 4 }, { y: 0.06, w: 0.355, f: 0.2, b: 0.1, n: 4 }, { y: 0.5, w: 0.37, f: 0.245, b: 0.1, n: 3.6 },
    { y: 0.95, w: 0.36, f: 0.225, b: 0.1, n: 3.6 }, { y: 1.02, w: 0.35, f: 0.205, b: 0.1, n: 3.6 },
  ]);
  const FLAP = new Loft([
    { y: -0.36, w: 0.345, f: 0.32, b: 0.02, n: 3.6 }, { y: -0.2, w: 0.365, f: 0.33, b: 0.02, n: 3.6 }, { y: -0.02, w: 0.365, f: 0.31, b: 0.02, n: 3.4 },
    { y: 0.045, w: 0.33, f: 0.2, b: 0.02, n: 3 }, { y: 0.065, w: 0.16, f: 0.07, b: 0.02, n: 2.6 },
  ]);
  const sides = {} as Record<'left' | 'right', { grp: Group; flap: Group; dangle: Group }>;
  for (const [id, s] of [['left', -1], ['right', 1]] as const) {
    const grp = new Group();
    grp.position.set(s * 0.985, 0.28, 0.1);
    grp.rotation.y = (s * Math.PI) / 2;
    grp.userData.pocket = id;
    bag.add(grp);
    const mat = id === 'left' ? fabL : fabR;
    grp.add(mesh(SP.geo(44, false, false, 4), mat));
    grp.add(mesh(new Loft([{ y: 0.98, w: 0.33, f: 0.19, b: 0.08, n: 3.6 }, { y: 0.985, w: 0.33, f: 0.19, b: 0.08, n: 3.6 }]).geo(32, true, false, 1), lining, 0, 0, 0, false));
    piping(grp, SP.ring(1.02, 0.004, 0, Math.PI, 20).pts, 0.016, webMat, false, 30);
    stitch(grp, SP.ring(0.12, 0.006, 0.08 * Math.PI, 0.92 * Math.PI, 16).pts, false, 30);
    const flap = new Group();
    flap.position.set(0, 1.07, -0.06);
    grp.add(flap);
    shell(flap, FLAP.geo(44, true, false, 4), mat);
    stitch(flap, FLAP.ring(-0.3, 0.006, 0.06 * Math.PI, 0.94 * Math.PI, 16).pts, false, 30);
    const dangle = new Group();
    dangle.position.copy(FLAP.at(-0.36, Math.PI / 2, 0.006));
    flap.add(dangle);
    dangle.add(mesh(ribbon([V(0, 0.16, 0.005), V(0, 0, 0), V(0, -0.1, -0.045)], V(0, 0, 1), 0.06, 0.01, 8), webMat));
    const b = buckle(0.62);
    b.clip.position.set(0, -0.13, -0.04);
    dangle.add(b.clip);
    b.socket.position.copy(SP.at(0.5, Math.PI / 2, 0.022));
    grp.add(b.socket);
    grp.add(mesh(ribbon([SP.at(0.47, Math.PI / 2, 0.006), SP.at(0.3, Math.PI / 2, 0.006), SP.at(0.12, Math.PI / 2, 0.006)], V(0, 0, 1), 0.06, 0.01, 8), webMat));
    sides[id] = { grp, flap, dangle };
  }

  // ---- gear
  const pine = std(0x0f5c4d, 0.5), pineLight = std(0x2f9480, 0.55), white = std(0xf7f8f5, 0.6), dark = std(0x26312d, 0.5, 0.2);
  const grey = std(0xc9d1cc, 0.45, 0.3), steel = std(0xc3ccc7, 0.3, 0.7), kraft = std(0xdcc9a6, 0.95), paper = std(0xfbfbf7, 0.9), ink = std(0x4d5a55, 0.9);
  const glass = std(0xfff1d6, 0.3, 0, { emissive: new Color(0xffc878), emissiveIntensity: 0.12 });
  const lamp = new PointLight(0xffc27a, 0, 7, 1.6);
  const flat = (m: Mesh) => { m.rotation.x = Math.PI / 2; return m; };
  const build: Record<string, (g: Group) => void> = {
    whistle(g) {
      const orange = std(0xe98a3c, 0.5);
      g.add(mesh(rbox(0.24, 0.085, 0.08, 0.025), orange, -0.03, 0, 0));
      g.add(flat(mesh(cyl(0.075, 0.08), orange, 0.1, 0.02, 0)));
      g.add(mesh(rbox(0.05, 0.02, 0.082, 0.006), dark, 0.0, 0.045, 0, false));
      g.add(mesh(new TorusGeometry(0.045, 0.01, 6, 16), steel, 0.2, 0.03, 0, false));
      g.rotation.z = 0.25;
    },
    headlamp(g) {
      const band = mesh(new TorusGeometry(0.2, 0.034, 8, 28), std(0x16302a, 0.9, 0, { bumpMap: rib, bumpScale: 0.8 }), 0, 0.02, -0.06);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1, 0.8, 1.2);
      g.add(band);
      g.add(mesh(rbox(0.21, 0.16, 0.12, 0.035), dark, 0, 0.02, 0.12));
      g.add(flat(mesh(cyl(0.058, 0.03, 0.058, 20), glass, 0, 0.02, 0.185, false)));
      g.add(flat(mesh(cyl(0.07, 0.02, 0.07, 20), grey, 0, 0.02, 0.172, false)));
      for (const [x, z] of [[0.33, 0.08], [0.4, 0.0]] as const) { // spare cells
        g.add(mesh(cyl(0.035, 0.2, 0.035, 14), amber, x, -0.02, z));
        g.add(mesh(cyl(0.036, 0.05, 0.036, 14), dark, x, 0.055, z, false));
        g.add(mesh(cyl(0.014, 0.02, 0.014, 8), steel, x, 0.09, z, false));
      }
      lamp.position.set(0, 0.1, 0.6);
      g.add(lamp);
    },
    matches(g) {
      g.add(mesh(rbox(0.3, 0.1, 0.19, 0.012), std(0xf0c56e, 0.8)));
      g.add(mesh(rbox(0.302, 0.07, 0.01, 0.004), std(0x6d3a2b, 0.95), 0, 0, 0.096, false));
      g.add(mesh(rbox(0.16, 0.012, 0.1, 0.004), pine, -0.03, 0.052, 0, false));
      const stick = mesh(rbox(0.26, 0.016, 0.016, 0.004), kraft, 0.06, 0.07, 0.02, false);
      stick.rotation.y = 0.5;
      g.add(stick);
      g.add(mesh(new SphereGeometry(0.018, 10, 8), std(0x8c2a1a, 0.7), 0.17, 0.07, -0.042, false));
      g.rotation.set(0.5, -0.4, 0);
    },
    aid(g) {
      g.add(mesh(rbox(0.5, 0.36, 0.17, 0.07), white));
      const cross = std(0x13896f, 0.6);
      g.add(mesh(rbox(0.19, 0.06, 0.02, 0.008), cross, 0, 0, 0.086, false), mesh(rbox(0.06, 0.19, 0.02, 0.008), cross, 0, 0, 0.086, false));
      g.add(mesh(rbox(0.46, 0.014, 0.176, 0.006), grey, 0, 0.11, 0, false));
      g.add(mesh(rbox(0.16, 0.035, 0.05, 0.012), webMat, 0, 0.19, 0));
    },
    docs(g) {
      g.add(mesh(rbox(0.5, 0.36, 0.035, 0.015), std(0x3c5b78, 0.75)));
      g.add(mesh(rbox(0.42, 0.26, 0.012, 0.004), paper, 0.0, -0.02, 0.016, false));
      g.add(mesh(rbox(0.5, 0.03, 0.04, 0.008), dark, 0, 0.15, 0, false));
      g.add(mesh(rbox(0.05, 0.03, 0.05, 0.008), amber, 0.19, 0.15, 0, false));
      for (let i = 0; i < 4; i++) g.add(mesh(rbox(0.3 - (i % 2) * 0.07, 0.014, 0.004, 0.001), ink, -0.03 - (i % 2) * 0.035, 0.06 - i * 0.045, 0.024, false));
      g.rotation.z = -0.06;
    },
    sheet(g) {
      g.add(mesh(rbox(0.36, 0.5, 0.012, 0.004), paper));
      g.add(mesh(rbox(0.2, 0.03, 0.004, 0.001), pine, -0.06, 0.2, 0.008, false));
      for (let i = 0; i < 7; i++) {
        g.add(mesh(rbox(0.19 - (i % 3) * 0.03, 0.014, 0.004, 0.001), ink, 0.03 - (i % 3) * 0.015, 0.13 - i * 0.052, 0.008, false));
        g.add(mesh(rbox(0.026, 0.026, 0.004, 0.001), i < 5 ? pine : ink, -0.13, 0.13 - i * 0.052, 0.008, false));
      }
      g.add(mesh(rbox(0.36, 0.004, 0.014, 0.001), std(0xd9dcd5, 0.9), 0, -0.02, 0.001, false)); // fold
      g.rotation.set(-0.08, 0.2, 0.05);
    },
    rations(g) {
      const foil = std(0xc7cec9, 0.38, 0.55);
      for (let i = 0; i < 3; i++) {
        g.add(mesh(rbox(0.4, 0.11, 0.26, 0.03), foil, (i - 1) * 0.015, (i - 1) * 0.115, 0));
        g.add(mesh(rbox(0.22, 0.07, 0.01, 0.004), i === 1 ? pine : amber, (i - 1) * 0.015 - 0.05, (i - 1) * 0.115, 0.131, false));
      }
      g.rotation.y = -0.3;
    },
    tins(g) {
      const tin = (x: number, y: number, col: number) => {
        g.add(mesh(cyl(0.17, 0.11, 0.17, 28), steel, x, y, 0));
        g.add(mesh(cyl(0.173, 0.075, 0.173, 28), std(col, 0.75), x, y, 0, false));
        g.add(mesh(new TorusGeometry(0.035, 0.008, 6, 14), grey, x + 0.05, y + 0.058, 0.03, false).rotateX(Math.PI / 2));
      };
      tin(-0.05, -0.065, 0xf4d29c); tin(0.05, 0.05, 0x8fcfbe);
      g.rotation.x = 0.35;
    },
    radio(g) {
      g.add(mesh(rbox(0.52, 0.32, 0.17, 0.05), pineLight));
      g.add(flat(mesh(cyl(0.1, 0.02, 0.1, 24), dark, -0.12, 0, 0.086, false)));
      g.add(flat(mesh(cyl(0.05, 0.03, 0.05, 18), amber, 0.12, 0.05, 0.09, false)));
      g.add(mesh(rbox(0.16, 0.022, 0.02, 0.005), amber, 0.12, -0.07, 0.086, false));
      const ant = mesh(cyl(0.009, 0.4, 0.006, 8), steel, -0.2, 0.34, -0.04, false);
      ant.rotation.z = 0.22;
      g.add(ant);
      g.add(mesh(rbox(0.04, 0.04, 0.12, 0.01), grey, 0.28, 0.02, 0.0));
      g.add(mesh(cyl(0.028, 0.06, 0.028, 12), dark, 0.3, 0.07, 0.05));
      g.add(mesh(rbox(0.14, 0.04, 0.03, 0.01), webMat, 0, 0.175, 0));
    },
    dog(g) {
      g.add(mesh(rbox(0.38, 0.5, 0.17, 0.06), kraft));
      g.add(mesh(rbox(0.36, 0.05, 0.03, 0.012), std(0xc4ae86, 0.95), 0, 0.26, 0));
      g.add(flat(mesh(cyl(0.12, 0.014, 0.12, 30), pine, 0, -0.02, 0.086, false)));
      const paw = std(0xf4eed3, 0.8);
      const pad = (x: number, y: number, r: number) => { const p = mesh(new SphereGeometry(r, 12, 8), paw, x, y, 0.094, false); p.scale.z = 0.3; return p; };
      g.add(pad(0, -0.045, 0.048), pad(-0.058, 0.02, 0.024), pad(0, 0.045, 0.024), pad(0.058, 0.02, 0.024));
    },
    bottle(g) {
      g.add(mesh(cyl(0.125, 0.5, 0.125, 28), steel, 0, -0.06, 0));
      g.add(mesh(cyl(0.125, 0.1, 0.07, 28), steel, 0, 0.24, 0));
      g.add(mesh(cyl(0.075, 0.07, 0.075, 20), pine, 0, 0.32, 0));
      g.add(mesh(new TorusGeometry(0.05, 0.012, 6, 16), pine, 0, 0.385, 0, false));
      g.add(mesh(cyl(0.128, 0.16, 0.128, 28), pineLight, 0, -0.1, 0, false));
    },
    filter(g) {
      g.add(mesh(cyl(0.065, 0.34, 0.065, 20), std(0x3a8fb0, 0.5)));
      g.add(mesh(cyl(0.07, 0.06, 0.07, 20), dark, 0, 0.19, 0));
      g.add(mesh(cyl(0.035, 0.06, 0.03, 14), white, 0, 0.25, 0));
      g.add(mesh(cyl(0.07, 0.05, 0.05, 20), dark, 0, -0.19, 0));
      g.add(mesh(cyl(0.067, 0.1, 0.067, 20), white, 0, 0.02, 0, false));
      g.rotation.z = 0.3;
    },
    stove(g) {
      g.add(mesh(cyl(0.2, 0.2, 0.2, 30), amber, 0, -0.13, 0));
      g.add(mesh(cyl(0.2, 0.07, 0.1, 30), amber, 0, 0.005, 0));
      g.add(mesh(cyl(0.203, 0.09, 0.203, 30), pine, 0, -0.14, 0, false));
      g.add(mesh(cyl(0.05, 0.06, 0.05, 14), dark, 0, 0.07, 0));
      g.add(mesh(cyl(0.035, 0.1, 0.035, 12), steel, 0, 0.15, 0));
      g.add(mesh(cyl(0.085, 0.05, 0.05, 20), steel, 0, 0.22, 0));
      for (let i = 0; i < 3; i++) {
        const arm = mesh(rbox(0.17, 0.018, 0.03, 0.006), steel, 0, 0.255, 0, false);
        arm.rotation.y = (i * TAU) / 3;
        arm.translateX(0.085);
        g.add(arm);
      }
      g.add(mesh(rbox(0.1, 0.02, 0.02, 0.006), dark, 0.09, 0.15, 0, false));
    },
  };

  type Item = { id: string; pocket: PocketId; grp: Group; rest: Vector3; slot: Vector3; i: number; k: number; sel: number; mark: Mesh | null; spin: number };
  const anchors: Record<PocketId, Group> = { lid: new Group(), main: new Group(), front: new Group(), left: new Group(), right: new Group() };
  anchors.lid.position.set(0, 2.66, 0.3);
  anchors.main.position.set(0, 2.56, 0.04);
  anchors.front.position.set(0, 0.95, 0.8);
  bag.add(anchors.lid, anchors.main, anchors.front);
  anchors.left.position.set(0, 0.8, 0.12); sides.left.grp.add(anchors.left);
  anchors.right.position.set(0, 0.8, 0.12); sides.right.grp.add(anchors.right);
  const layoutOf: Record<PocketId, [string, number, number, number][]> = {
    lid: [['whistle', -0.66, 0.92, 0.32], ['headlamp', 0, 1.08, 0.32], ['matches', 0.66, 0.92, 0.32]],
    main: [['rations', -0.98, 0.84, 0.25], ['tins', -0.33, 1.1, 0.25], ['radio', 0.36, 1.1, 0.25], ['dog', 1.0, 0.84, 0.25]],
    front: [['aid', -0.66, 0.62, 0.5], ['docs', 0, 0.9, 0.55], ['sheet', 0.66, 0.62, 0.5]],
    left: [['bottle', -0.3, 0.8, 0.42], ['filter', 0.3, 0.9, 0.42]],
    right: [['stove', 0, 0.82, 0.42]],
  };
  const items: Record<string, Item> = {};
  const hitMat = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const pocket of Object.keys(layoutOf) as PocketId[]) layoutOf[pocket].forEach(([id, x, y, z], i) => {
    const grp = new Group(), inner = new Group();
    build[id](inner);
    grp.add(inner);
    grp.add(mesh(new SphereGeometry(0.34, 8, 6), hitMat, 0, 0, 0, false)); // a generous tap target
    grp.userData.item = id;
    grp.visible = false;
    anchors[pocket].add(grp);
    items[id] = { id, pocket, grp, rest: V(x * 0.25, -0.25, -0.3), slot: V(x, y, z), i, k: 0, sel: 0, mark: null, spin: 0 };
  });

  // ---- state
  const POCKETS: PocketId[] = ['lid', 'main', 'front', 'left', 'right'];
  const HOME = { yaw: -0.46, pitch: 0.13 };
  const FOCUS: Record<PocketId, { yaw: number; pitch: number }> = {
    lid: { yaw: -0.34, pitch: 0.4 }, main: { yaw: -0.3, pitch: 0.36 }, front: { yaw: -0.36, pitch: 0.15 }, left: { yaw: 0.95, pitch: 0.16 }, right: { yaw: -0.98, pitch: 0.16 },
  };
  const pk = { lid: 0, main: 0, front: 0, left: 0, right: 0 } as Record<PocketId, number>;
  let openId: PocketId | null = null, selId: string | null = null, hoverPocket: PocketId | null = null, hoverItem: string | null = null;
  let yaw = HOME.yaw - (o.still ? 0 : 0.9), yawT = HOME.yaw, yawV = 0, pitch = HOME.pitch, pitchT = HOME.pitch, zoom = 1, zoomT = 1, scrollYaw = 0, scrollYawT = 0;
  let fitClosed = 1, fitOpen = 1, dragging = false, focusing = !o.still;

  const applyPocket = (id: PocketId, k: number) => {
    if (id === 'lid') {
      lidZip(smooth(0, 0.5, k));
      lidTop.rotation.x = -0.6 * back(smooth(0.3, 1, k));
    } else if (id === 'main') {
      const a = smooth(0, 0.3, k), b = smooth(0.18, 1, k);
      lid.rotation.x = -2.0 * back(b);
      for (const d of dangles) d.rotation.x = -0.32 * a * (1 - b) - lid.rotation.x * 0.94;
    } else if (id === 'front') {
      frontZip(smooth(0, 0.55, k));
      const ang = 0.5 * back(smooth(0.35, 1, k));
      door.rotation.x = ang;
      for (const { g, s } of gussets) { // keep the bellows attached to the swinging edge
        const p = g.getAttribute('position') as BufferAttribute, y = 1.08, z = 0.1;
        p.setXYZ(2, s * 0.58, y * Math.cos(ang) - z * Math.sin(ang), y * Math.sin(ang) + z * Math.cos(ang));
        p.needsUpdate = true;
      }
    } else {
      const sd = sides[id], a = smooth(0, 0.35, k), b = smooth(0.2, 1, k);
      sd.flap.rotation.x = -1.25 * back(b);
      sd.dangle.rotation.x = 0.5 * a * (1 - b) + 0.7 * b;
    }
  };
  POCKETS.forEach((id) => applyPocket(id, 0));

  const accent = new Color(o.theme === 'dark' ? 0x6fcdb5 : 0x0f5c4d);
  const markMat = new MeshBasicMaterial({ color: accent });
  const ghostMat = new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.5, depthWrite: false });
  const ringMat = new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9 });
  const selRing = new Mesh(new TorusGeometry(0.4, 0.012, 6, 48), ringMat);
  selRing.visible = false;
  const target = V(), ringQ = new Quaternion();

  // ---- render loop: on demand, continuous only while something moves
  type Tween = { t0: number; dur: number; fn: (k: number) => void; done?: () => void };
  const tweens: Tween[] = [];
  let raf = 0, visible = true, last = 0;
  const tween = (dur: number, fn: (k: number) => void, done?: () => void, delay = 0) => { tweens.push({ t0: performance.now() + delay, dur, fn, done }); invalidate(); };
  const invalidate = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    let busy = false;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], k = clamp((now - tw.t0) / tw.dur, 0, 1);
      if (now >= tw.t0) tw.fn(k);
      if (k >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    if (tweens.length) busy = true;

    // view: inertia after a drag, then everything eases to its target
    if (!dragging && Math.abs(yawV) > 0.002) { yawT += yawV * dt; yawV *= Math.exp(-dt * 3.2); busy = true; } else if (!dragging) yawV = 0;
    if (!dragging) pitchT += (clamp(pitchT, -0.12, 0.62) - pitchT) * Math.min(1, dt * 10);
    const f = 1 - Math.exp(-dt * (focusing ? 4.5 : 16));
    yaw += (yawT - yaw) * f; pitch += (pitchT - pitch) * f; zoom += (zoomT - zoom) * (1 - Math.exp(-dt * 10)); scrollYaw += (scrollYawT - scrollYaw) * (1 - Math.exp(-dt * 6));
    if (o.still) { yaw = yawT; pitch = pitchT; zoom = zoomT; scrollYaw = 0; }
    if (Math.abs(yawT - yaw) + Math.abs(pitchT - pitch) + Math.abs(zoomT - zoom) + Math.abs(scrollYawT - scrollYaw) > 0.0015) busy = true; else focusing = false;
    turn.rotation.y = yaw + scrollYaw;
    tilt.rotation.x = pitch;

    // pockets
    let floating = false;
    for (const id of POCKETS) {
      const goal = openId === id ? 1 : 0;
      if (pk[id] !== goal) {
        pk[id] = o.still ? goal : clamp(pk[id] + Math.sign(goal - pk[id]) * dt / (id === 'main' ? 1.15 : 0.95), 0, 1);
        applyPocket(id, pk[id]);
        busy = true;
      }
      const glow = hoverPocket === id && pk[id] < 0.5 ? 0.16 : 0;
      for (const m of hl[id]) if (Math.abs(m.emissiveIntensity - glow) > 0.002) { m.emissiveIntensity += (glow - m.emissiveIntensity) * Math.min(1, dt * 12); busy = true; }
    }
    const fk = ease(Math.max(pk.lid, pk.main, pk.front, pk.left, pk.right));
    {
      bag.position.y = FRAME.closed.base + (FRAME.open.base - FRAME.closed.base) * fk;
      ground.position.y = bag.position.y - 0.002;
      pivot.scale.setScalar((fitClosed + (fitOpen - fitClosed) * fk) * zoom);
    }
    // gear: rises out of an open pocket and hovers there
    const t = now / 1000;
    for (const id in items) {
      const it = items[id], k = pk[it.pocket];
      const c = smooth(0.4 + it.i * 0.07, 0.82 + it.i * 0.06, k);
      it.grp.visible = c > 0.001;
      if (!it.grp.visible) continue;
      floating = true;
      const want = selId === id ? 1 : 0;
      it.sel += (want - it.sel) * Math.min(1, dt * 9);
      if (Math.abs(want - it.sel) > 0.004) busy = true;
      const e = back(c), bob = o.still ? 0 : Math.sin(t * 1.5 + it.i * 1.7) * 0.022 * c;
      it.grp.position.lerpVectors(it.rest, it.slot, e);
      it.grp.position.y += bob + it.sel * 0.07 + (hoverItem === id ? 0.03 : 0);
      it.grp.position.z += it.sel * 0.12;
      it.grp.scale.setScalar((0.3 + 0.7 * c) * (1 + it.sel * 0.16));
      it.spin += dt * 0.9 * it.sel;
      if (it.sel < 0.01) it.spin *= Math.exp(-dt * 5);
      const inner = it.grp.children[0];
      inner.rotation.y = (o.still ? 0 : Math.sin(t * 0.9 + it.i) * 0.12) + it.spin;
    }
    if (selId && items[selId].grp.visible) {
      const it = items[selId];
      selRing.visible = true;
      if (selRing.parent !== it.grp.parent) it.grp.parent!.add(selRing);
      selRing.position.copy(it.grp.position);
      selRing.quaternion.copy(it.grp.parent!.getWorldQuaternion(ringQ)).invert(); // always face the viewer
      selRing.scale.setScalar(it.sel * (1 + (o.still ? 0 : Math.sin(t * 3) * 0.03)));
      ringMat.opacity = 0.85 * it.sel;
    } else selRing.visible = false;

    renderer.render(scene, camera);
    if (!o.still && visible && !document.hidden && (busy || floating)) invalidate();
    else if (tweens.length) invalidate();
  }

  // ---- layout: fit the bag to its zone, find the phone in world space
  function layout() {
    const r = o.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, r.width < 640 ? 1.75 : 2));
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    const z = o.zone.getBoundingClientRect();
    const wpp = visH(0) / r.height;
    fitClosed = Math.min((z.width * wpp) / FRAME.closed.w, (z.height * wpp) / FRAME.closed.h);
    fitOpen = Math.min((z.width * wpp) / FRAME.open.w, (z.height * wpp) / FRAME.open.h);
    pivot.position.set((z.left + z.width / 2 - r.left - r.width / 2) * wpp, -(z.top + z.height / 2 - r.top - r.height / 2) * wpp, 0);
    sun.target.position.copy(pivot.position);
    sun.position.copy(pivot.position).add(V(-5, 8, 9));
    rim.target.position.copy(pivot.position);
    rim.position.copy(pivot.position).add(V(6, 3, -7));
    const p = o.phone.getBoundingClientRect();
    const tz = 1.2, wppT = visH(tz) / r.height;
    target.set((p.left + p.width / 2 - r.left - r.width / 2) * wppT, -(p.top + p.height * 0.3 - r.top - r.height / 2) * wppT, tz);
    invalidate();
  }
  new ResizeObserver(layout).observe(o.host);
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) invalidate(); }).observe(o.host);
  document.addEventListener('visibilitychange', invalidate);

  // ---- pointer: drag to turn, pinch or ctrl+wheel to zoom, tap to open and pick
  const ray = new Raycaster(), ndc = new Vector2();
  const pocketParts: Object3D[] = [body, throat, lid, door, sides.left.grp, sides.right.grp];
  const pick = (ev: PointerEvent): { item?: string; pocket?: PocketId } => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const list = pocketParts.concat(Object.values(items).filter((it) => it.grp.visible && pk[it.pocket] > 0.6).map((it) => it.grp));
    for (const hit of ray.intersectObjects(list, true)) {
      let n: Object3D | null = hit.object;
      while (n && !n.userData.item && !n.userData.pocket) n = n.parent;
      if (n?.userData.item) return { item: n.userData.item };
      if (n?.userData.pocket) return { pocket: n.userData.pocket };
    }
    return {};
  };
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0, downAt = 0, pinch = 0, lastMove = 0;
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size === 1) { moved = 0; downAt = performance.now(); lastMove = downAt; yawV = 0; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', (ev) => {
    const p = pts.get(ev.pointerId);
    if (!p) { // hover
      if (ev.pointerType !== 'mouse') return;
      const h = pick(ev);
      const hp = h.pocket ?? null, hi = h.item ?? null;
      if (hp !== hoverPocket || hi !== hoverItem) { hoverPocket = hp; hoverItem = hi; canvas.style.cursor = hp || hi ? 'pointer' : 'grab'; invalidate(); }
      return;
    }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomT = clamp(zoomT * (d / pinch), 0.9, 1.7);
      pinch = d; moved += 20;
      invalidate();
      return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6) return;
    dragging = true; focusing = false;
    canvas.style.cursor = 'grabbing';
    const now = performance.now(), dtm = Math.max(8, now - lastMove) / 1000;
    lastMove = now;
    yawT += dx * 0.0085;
    yawV = yawV * 0.4 + ((dx * 0.0085) / dtm) * 0.6;
    if (ev.pointerType !== 'touch') { // on touch, vertical movement belongs to page scrolling
      const over = pitchT < -0.12 || pitchT > 0.62 ? 0.35 : 1;
      pitchT = clamp(pitchT + dy * 0.005 * over, -0.3, 0.8);
    }
    invalidate();
  });
  const up = (ev: PointerEvent) => {
    if (!pts.delete(ev.pointerId)) return;
    pinch = 0;
    if (pts.size) return;
    const tap = !dragging && moved < 8 && performance.now() - downAt < 600 && ev.type === 'pointerup';
    if (performance.now() - lastMove > 90) yawV = 0;
    dragging = false;
    canvas.style.cursor = 'grab';
    if (tap) {
      const h = pick(ev);
      if (h.item) o.onItem(h.item);
      else if (h.pocket) o.onPocket(h.pocket);
    }
    invalidate();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (hoverPocket || hoverItem) { hoverPocket = null; hoverItem = null; invalidate(); } });
  canvas.addEventListener('wheel', (ev) => { // plain wheel scrolls the page; pinch on a trackpad arrives as ctrl+wheel
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    zoomT = clamp(zoomT * Math.exp(-ev.deltaY * 0.012), 0.9, 1.7);
    invalidate();
  }, { passive: false });
  canvas.style.cursor = 'grab';

  // ---- theme
  const themes = {
    light: { sky: 0xffffff, gnd: 0xd5ddd8, hemi: 1.55, sun: 0xfff1dc, sunI: 3.0, rim: 0xcfeee4, rimI: 1.0, lamp: 0, glass: 0.12, shadow: 0.15, accent: 0x0f5c4d, exp: 1.08 },
    dark: { sky: 0xa9cfc4, gnd: 0x0e1412, hemi: 0.75, sun: 0xcfe9df, sunI: 1.5, rim: 0x6fcdb5, rimI: 2.2, lamp: 9, glass: 3, shadow: 0.5, accent: 0x6fcdb5, exp: 1.15 },
  };
  let cur = { ...themes[o.theme] };
  const cA = new Color(), cB = new Color();
  const mix = (a: number, b: number, k: number) => cA.set(a).lerp(cB.set(b), k).getHex();
  function applyTheme(v: typeof cur) {
    hemi.color.set(v.sky); hemi.groundColor.set(v.gnd); hemi.intensity = v.hemi;
    sun.color.set(v.sun); sun.intensity = v.sunI; rim.color.set(v.rim); rim.intensity = v.rimI;
    lamp.intensity = v.lamp; glass.emissiveIntensity = v.glass; groundMat.opacity = v.shadow;
    renderer.toneMappingExposure = v.exp;
    accent.set(v.accent); markMat.color.copy(accent); ghostMat.color.copy(accent); ringMat.color.copy(accent);
  }
  applyTheme(cur);

  const focus = (v: { yaw: number; pitch: number }) => {
    if (dragging) return;
    yawT = v.yaw + TAU * Math.round((yawT - v.yaw) / TAU);
    pitchT = v.pitch; yawV = 0; focusing = true;
  };
  if (o.pose) { openId = o.pose; yawT = FOCUS[o.pose].yaw; pitchT = FOCUS[o.pose].pitch; }
  layout();
  requestAnimationFrame(() => requestAnimationFrame(() => { (window as any).__sceneReady = true; }));

  return {
    open(id) {
      if (openId === id) return;
      openId = id;
      if (selId && (!id || items[selId].pocket !== id)) selId = null;
      focus(id ? FOCUS[id] : HOME);
      invalidate();
    },
    select(id) { selId = id && items[id] ? id : null; invalidate(); },
    setTheme(t) {
      const from = { ...cur }, to = themes[t];
      tween(800, (k) => {
        const e = ease(k), v: any = {};
        for (const key in to) { const a = (from as any)[key], b = (to as any)[key]; v[key] = a > 255 || b > 255 ? mix(a, b, e) : a + (b - a) * e; }
        cur = v;
        applyTheme(v);
      });
    },
    view(cmd) {
      focusing = true; yawV = 0;
      if (cmd === 'left') yawT -= 0.7;
      else if (cmd === 'right') yawT += 0.7;
      else if (cmd === 'in') zoomT = clamp(zoomT * 1.22, 0.9, 1.7);
      else if (cmd === 'out') zoomT = clamp(zoomT / 1.22, 0.9, 1.7);
      else { const v = openId ? FOCUS[openId] : HOME; yawT = v.yaw + TAU * Math.round((yawT - v.yaw) / TAU); pitchT = v.pitch; zoomT = 1; }
      invalidate();
    },
    scroll(p) { scrollYawT = (clamp(p, 0, 1) - 0.5) * 0.9; invalidate(); },
    reset() {
      for (const id in items) {
        const it = items[id], m = it.mark;
        if (!m) continue;
        it.mark = null;
        tween(250, (k) => m.scale.setScalar(Math.max(0.0001, 1 - k)), () => m.removeFromParent());
      }
      selId = null;
      zoomT = 1;
      invalidate();
    },
    log(id, onArrive) {
      const it = items[id];
      if (!it || it.mark || !it.grp.visible) { onArrive(); return; }
      // marker above the item (reserves the id straight away)
      const mark = new Mesh(new SphereGeometry(0.06, 16, 12), markMat);
      mark.position.set(0, 0.42, 0);
      mark.scale.setScalar(0.0001);
      it.grp.add(mark);
      it.mark = mark;
      tween(420, (k) => mark.scale.setScalar(Math.max(0.0001, back(k))), undefined, 380);
      // a ghost copy flies to the phone
      tween(1, () => {}, () => {
        it.grp.updateWorldMatrix(true, true);
        const ghost = it.grp.clone(true);
        ghost.traverse((n) => {
          const m = n as Mesh;
          if (m.isMesh) { if (m.material === hitMat || m.material === markMat) m.visible = false; else m.material = ghostMat; m.castShadow = false; m.receiveShadow = false; }
          if ((n as any).isLight) n.visible = false;
        });
        const p0 = V(), s0 = V();
        it.grp.matrixWorld.decompose(p0, ghost.quaternion, s0);
        ghost.position.copy(p0);
        ghost.scale.copy(s0);
        scene.add(ghost);
        const p2 = target.clone();
        const p1 = p0.clone().lerp(p2, 0.45).add(V(0, 0.8 * pivot.scale.x, 2));
        const a = V(), b = V();
        ghostMat.opacity = 0.5;
        tween(850, (k) => {
          const e = ease(k);
          a.copy(p0).lerp(p1, e);
          b.copy(p1).lerp(p2, e);
          ghost.position.copy(a.lerp(b, e));
          ghost.scale.copy(s0).multiplyScalar(1 - 0.7 * e);
          ghost.rotation.y += 0.03;
          ghostMat.opacity = 0.5 * (1 - Math.max(0, (k - 0.8) / 0.2));
        }, () => { ghost.removeFromParent(); onArrive(); });
      }, 260);
    },
  };
}
