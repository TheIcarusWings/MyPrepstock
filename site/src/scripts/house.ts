// The home page hero: a procedural three.js cutaway house the visitor can turn, look into and stock.
// No external models or textures: the house is a section through walls, floors and the ground it stands
// on, furnished with the places a household really keeps supplies. Floorboards, tiles, bricks and roof
// tiles are small canvas textures drawn here. Loaded lazily by site-house.ts, never under
// prefers-reduced-motion or Save-Data.
import {
  ACESFilmicToneMapping, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry,
  Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap,
  PerspectiveCamera, PointLight, Quaternion, Raycaster, RepeatWrapping, Scene, Shape, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Theme = 'light' | 'dark';
export type PlaceId = 'pantry' | 'cellar' | 'garage' | 'bath' | 'hall';
export type ViewCmd = 'left' | 'right' | 'in' | 'out' | 'reset';
export interface HouseOptions {
  zone: HTMLElement; // the stage; the canvas fills it
  theme: Theme;
  label: string;
  still?: boolean; // poster capture: fixed pose, no motion
  pose?: PlaceId | null; // poster capture: which place is open
  onPlace(id: PlaceId): void; // a room or cupboard was tapped
  onItem(id: string): void; // a supply was tapped
  onBag(): void; // the go-bag by the door was tapped
  onAway(): void; // a tap outside the house
}
export interface HouseApi {
  open(id: PlaceId | null): void;
  select(id: string | null): void;
  hint(id: PlaceId | null): void;
  /** Marks the item as logged and returns where it is on screen, or null when it is out of sight. */
  log(id: string): { x: number; y: number } | null;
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

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const rep = (t: CanvasTexture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

const rbox = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
const cyl = (r: number, h: number, r2 = r, seg = 20) => new CylinderGeometry(r2, r, h, seg);
function mesh(geo: BufferGeometry, mat: any, x = 0, y = 0, z = 0, shadow = true) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
const std = (color: number, roughness = 0.8, metalness = 0, extra: Record<string, unknown> = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...extra });

// ---------------------------------------------------------------- the plan (metres, more or less)
// x runs left to right, y up, z towards the viewer. The front wall is cut away at ZF.
const ZF = 0.95, ZB = -0.95, T = 0.1, SL = 0.12;
const GL = -3.5, GR = -1.25; // garage, inside faces
const HL = -1.15, HX = 0.35, R = 3.1; // house: inside left, hall/kitchen partition, inside right
const UX = 0.75; // bathroom/bedroom partition
const F1 = 2.25, F2 = 4.4, RISE = 1.6; // first floor, attic floor, roof rise
const CY = -2.05; // cellar floor
const GH1 = 2.0, GH2 = 2.5; // garage roof, low and high side
const DOOR_H = 1.88;

export function createHouse(o: HouseOptions): HouseApi | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', o.label);
  o.zone.appendChild(canvas);

  const scene = new Scene();
  const FOV = 24, CAM_Z = 17;
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  camera.position.set(0, 0, CAM_Z);
  const VIS_H = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);

  // daylight comes in through the open front; every room also has its own lamp
  const hemi = new HemisphereLight(0xffffff, 0xd5ddd8, 1.5);
  const sun = new DirectionalLight(0xfff1dc, 3);
  sun.castShadow = true;
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 1; sc.far = 40;
  sun.position.set(-6, 7.5, 13);
  const rim = new DirectionalLight(0xbfe9dc, 0.9);
  rim.position.set(7, 5, -6);
  scene.add(hemi, sun, sun.target, rim, rim.target);

  // pivot is scaled by the framing; tilt carries the pitch, turn the yaw; the house slides so the focus sits at the centre
  const pivot = new Group(), tilt = new Group(), turn = new Group(), house = new Group();
  turn.add(house); tilt.add(turn); pivot.add(tilt); scene.add(pivot);

  // ---- textures drawn here
  const planksT = canvasTex(128, 64, (c) => {
    for (let i = 0; i < 4; i++) {
      const v = 200 + ((i * 37) % 3) * 14;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(0, i * 16, 128, 16);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(0, i * 16, 128, 1); c.fillRect((i * 53) % 128, i * 16, 1, 16);
    }
  });
  const tilesT = canvasTex(32, 32, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 32, 32); c.fillStyle = 'rgba(40,70,70,.3)'; c.fillRect(0, 0, 32, 2); c.fillRect(0, 0, 2, 32); });
  const brickT = canvasTex(64, 32, (c) => {
    c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, 64, 32);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) {
      const v = 205 + ((r * 2 + i) * 29) % 40;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(((i * 32 + r * 16) % 64) + 1, r * 16 + 1, 30, 14);
      if ((i * 32 + r * 16) % 64 + 31 > 64) c.fillRect(0, r * 16 + 1, ((i * 32 + r * 16) % 64) + 31 - 64, 14);
    }
  });
  const roofT = canvasTex(32, 32, (c) => {
    c.fillStyle = '#e6e6e6'; c.fillRect(0, 0, 32, 32);
    for (let r = 0; r < 2; r++) for (let i = -1; i < 2; i++) {
      c.fillStyle = r ? '#ffffff' : '#f1f1f1';
      c.beginPath(); if (c.roundRect) c.roundRect(i * 32 + r * 16 + 1, r * 16, 30, 17, [0, 0, 9, 9]); else c.rect(i * 32 + r * 16 + 1, r * 16, 30, 17); c.fill();
      c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(i * 32 + r * 16, r * 16, 32, 2);
    }
  });

  // ---- materials
  const C = { pine: 0x0f5c4d, pineLight: 0x2f9480, amber: 0xe7b25c, cream: 0xf3eee2, wood: 0xc9a273, steel: 0xb9c2bd };
  const ext = std(0xf1ece0, 0.92), trim = std(0xffffff, 0.7), ceil = std(0xf7f6f1, 0.95);
  const concrete = std(0xc2c7c2, 0.95), soil = std(0x9c988b, 1), grass = std(0x8fb596, 1);
  const roofMat = std(0xbf6f52, 0.85, 0, { map: rep(roofT, 9, 7) }), roofMatG = std(0xbf6f52, 0.85, 0, { map: rep(roofT, 8, 6) });
  const pine = std(C.pine, 0.55), pineLight = std(C.pineLight, 0.6), amber = std(C.amber, 0.55), white = std(0xf7f8f5, 0.6);
  const dark = std(0x26312d, 0.5, 0.2), grey = std(0xc9d1cc, 0.45, 0.3), steel = std(C.steel, 0.32, 0.7), brass = std(0xd9b46a, 0.35, 0.7);
  const wood = std(C.wood, 0.75), woodDark = std(0x9b7650, 0.8), kraft = std(0xdcc9a6, 0.95), paper = std(0xfbfbf7, 0.9);
  const cab = std(0xf4f1e8, 0.7), cabIn = std(0xe3ddcf, 0.9);
  const glass = std(0xc7dde2, 0.2, 0.1, { emissive: new Color(0xffd9a0), emissiveIntensity: 0.05 });
  const bulb = std(0xfff4dc, 0.4, 0, { emissive: new Color(0xffd08a), emissiveIntensity: 0.3 });
  const mirror = std(0xdfeceb, 0.12, 0.85);
  const bottle = std(0xbfe0ee, 0.15, 0, { transparent: true, opacity: 0.62 });
  const hitMat = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  // the doors of each place get their own material so they can glow under the pointer
  const doorMats: Record<PlaceId, MeshStandardMaterial> = {
    pantry: std(C.pine, 0.55, 0, { emissive: new Color(0x6fcdb5), emissiveIntensity: 0 }),
    hall: std(C.pine, 0.55, 0, { emissive: new Color(0x6fcdb5), emissiveIntensity: 0 }),
    garage: std(C.pine, 0.6, 0, { emissive: new Color(0x6fcdb5), emissiveIntensity: 0 }),
    bath: std(0xdfeceb, 0.12, 0.85, { emissive: new Color(0x6fcdb5), emissiveIntensity: 0 }),
    cellar: std(0x9aa6a0, 0.4, 0.65, { emissive: new Color(0x6fcdb5), emissiveIntensity: 0 }),
  };

  /** An axis-aligned block between two corners. */
  const span = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: any, parent: Object3D = house, shadow = true) => {
    const m = mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, shadow);
    parent.add(m);
    return m;
  };
  const add = (m: Object3D, parent: Object3D = house) => { parent.add(m); return m; };
  const prism = (pts: [number, number][], z0: number, depth: number, mat: any) => {
    const s = new Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const m = mesh(new ExtrudeGeometry(s, { depth, bevelEnabled: false }), mat, 0, 0, z0);
    house.add(m);
    return m;
  };

  // ---- the ground, cut through like the house: lawn on top, the cellar set into it
  span(GL - 0.8, HX - T, -2.3, -SL, ZB - 0.8, ZF, soil);
  span(R + T, R + 0.8, -2.3, -SL, ZB - 0.8, ZF, soil);
  span(HX - T, R + T, -2.3, CY, ZB - 0.8, ZF, soil);
  span(HX - T, R + T, CY, -SL, ZB - 0.8, ZB - T, soil);
  span(GL - 0.8, GL - T, -SL, -0.02, ZB - 0.8, ZF, grass); span(R + T, R + 0.8, -SL, -0.02, ZB - 0.8, ZF, grass); span(GL - T, R + T, -SL, -0.02, ZB - 0.8, ZB - T, grass);
  span(HX - T, HX, CY, -SL, ZB - T, ZF, concrete); span(R, R + T, CY, -SL, ZB - T, ZF, concrete); span(HX, R, CY, -SL, ZB - T, ZB, concrete);

  // ---- shell: slabs, walls, partitions, gable, roof
  span(GL - T, R + T, -SL, 0, ZB - T, ZF, concrete);
  span(GR, R + T, 0, F2, ZB - T, ZB, ext);
  span(GR, HL, 0, F2, ZB, ZF, ext);
  span(R, R + T, 0, F2, ZB, ZF, ext);
  span(HL, R, F1 - SL, F1, ZB, ZF, ceil);
  span(GR, R + T, F2 - SL, F2, ZB - T, ZF, ceil);
  span(HX - 0.04, HX + 0.04, 0, F1 - SL, ZB, ZF, ext);
  span(UX - 0.04, UX + 0.04, F1, F2 - SL, ZB, ZF, ext);
  const MX = (GR + R + T) / 2, HW = (R + T - GR) / 2;
  prism([[GR, F2], [R + T, F2], [MX, F2 + RISE]], ZB - T, T, ext);
  {
    const a = Math.atan2(RISE, HW), len = Math.hypot(HW, RISE) + 0.34;
    for (const s of [-1, 1]) {
      const m = mesh(new BoxGeometry(len, 0.1, ZF - ZB + T + 0.16), roofMat, MX + s * (Math.cos(a) * len / 2 - Math.sin(a) * 0.05), F2 + RISE - Math.sin(a) * len / 2 + Math.cos(a) * 0.05, (ZF + ZB - T - 0.16) / 2);
      m.rotation.z = -s * a;
      house.add(m);
    }
    const ridge = mesh(cyl(0.075, ZF - ZB + T + 0.2, 0.075, 10), std(0xa85d44, 0.85), MX, F2 + RISE + 0.07, (ZF + ZB - T - 0.16) / 2);
    ridge.rotation.x = Math.PI / 2;
    house.add(ridge);
    span(2.15, 2.55, F2 + 0.35, F2 + 1.7, -0.62, -0.2, std(0xd8cfc0, 0.95, 0, { map: rep(brickT, 2, 6) }));
    span(2.1, 2.6, F2 + 1.7, F2 + 1.78, -0.67, -0.15, concrete);
  }
  // garage: a lean-to with a sectional door that lifts
  prism([[GL - T, 0], [GR, 0], [GR, GH2], [GL - T, GH1]], ZB - T, T, ext);
  span(GL - T, GL, 0, GH1, ZB, ZF, ext);
  prism([[GL - T, DOOR_H], [GR, DOOR_H], [GR, GH2], [GL - T, GH1]], ZF - T, T, ext);
  {
    const b = Math.atan2(GH2 - GH1, GR - GL + T), len = Math.hypot(GR - GL + T, GH2 - GH1) + 0.3;
    const m = mesh(new BoxGeometry(len, 0.08, ZF - ZB + T + 0.16), roofMatG, GR - Math.cos(b) * len / 2 - Math.sin(b) * 0.04, GH2 - Math.sin(b) * len / 2 + Math.cos(b) * 0.04, (ZF + ZB - T - 0.16) / 2);
    m.rotation.z = b;
    house.add(m);
  }
  const panels: Mesh[] = [];
  {
    const n = 5, ph = DOOR_H / n;
    for (let i = 0; i < n; i++) {
      const p = mesh(rbox(GR - GL - 0.03, ph - 0.012, 0.05, 0.012), doorMats.garage);
      for (const y of [-0.09, 0.09]) p.add(mesh(new BoxGeometry(GR - GL - 0.2, 0.012, 0.012), std(0x0b4a3e, 0.6), 0, y, 0.026, false));
      if (i === 3) for (const x of [-0.7, 0, 0.7]) p.add(mesh(rbox(0.46, 0.2, 0.012, 0.03), glass, x, 0, 0.026, false));
      if (i === 0) p.add(mesh(rbox(0.3, 0.04, 0.04, 0.012), steel, 0, 0.05, 0.04, false));
      house.add(p);
      panels.push(p);
    }
  }

  // ---- rooms: a liner of wall colour and flooring inside the shell
  const liner = (x0: number, x1: number, y0: number, y1: number, wall: any, floor: any) => {
    span(x0, x1, y0, y1, ZB, ZB + 0.015, wall, house, false);
    span(x0, x0 + 0.015, y0, y1, ZB, ZF, wall, house, false);
    span(x1 - 0.015, x1, y0, y1, ZB, ZF, wall, house, false);
    span(x0, x1, y0, y0 + 0.015, ZB, ZF, floor, house, false);
  };
  const floorWood = (w: number) => std(0xd9b98c, 0.8, 0, { map: rep(planksT, w / 1.6, 2.4) });
  liner(HX + 0.04, R, 0, F1 - SL, std(0xdde8de, 0.95), floorWood(R - HX));
  liner(HL, HX - 0.04, 0, F1 - SL, std(0xf3ead6, 0.95), floorWood(HX - HL));
  liner(HL, UX - 0.04, F1, F2 - SL, std(0xd6e6e6, 0.95), std(0xe9f0ef, 0.6, 0, { map: rep(tilesT, 7, 7) }));
  liner(UX + 0.04, R, F1, F2 - SL, std(0xf0e2d3, 0.95), floorWood(R - UX));
  liner(GL, GR, 0, DOOR_H, std(0xd3d7d2, 0.95), std(0xb9beb9, 0.95));
  liner(HX, R, CY, -SL, std(0xb9aa9b, 1, 0, { map: rep(brickT, 7, 6) }), std(0x9fa39f, 1));
  span(HL, UX - 0.04, F1, F1 + 1.05, ZB + 0.015, ZB + 0.03, std(0xf4f8f7, 0.45, 0, { map: rep(tilesT, 9, 5) }), house, false); // tiled dado

  const win = (x: number, y: number, w: number, h: number) => {
    const g = new Group();
    g.position.set(x, y, ZB + 0.03);
    g.add(mesh(rbox(w + 0.1, h + 0.1, 0.05, 0.015), trim, 0, 0, 0, false), mesh(new BoxGeometry(w, h, 0.02), glass, 0, 0, 0.02, false));
    g.add(mesh(new BoxGeometry(0.03, h, 0.03), trim, 0, 0, 0.03, false), mesh(new BoxGeometry(w, 0.03, 0.03), trim, 0, 0, 0.03, false));
    g.add(mesh(rbox(w + 0.18, 0.04, 0.1, 0.01), trim, 0, -h / 2 - 0.06, 0.04));
    house.add(g);
    return g;
  };
  win(2.42, 1.52, 0.8, 0.62); win(2.05, F1 + 1.2, 0.9, 0.9); win(-0.72, F1 + 1.45, 0.46, 0.46);
  for (const [y, z] of [[1.3, 0.1], [F1 + 1.2, 0.1]] as const) { // windows on the outside of the right wall
    const g = win(0, 0, 0.7, 0.8);
    g.position.set(R + T + 0.005, y, z);
    g.rotation.y = Math.PI / 2;
  }

  /** A hanging lamp and the light it gives. */
  const lamps = {} as Record<'pantry' | 'hall' | 'bath' | 'bed' | 'garage' | 'cellar', PointLight>;
  const pendant = (id: keyof typeof lamps, x: number, yTop: number, drop: number, z: number, shade: any | null) => {
    add(mesh(cyl(0.008, drop, 0.008, 6), dark, x, yTop - drop / 2, z, false));
    if (shade) add(mesh(new CylinderGeometry(0.05, 0.17, 0.14, 20, 1, true), shade, x, yTop - drop - 0.05, z));
    add(mesh(new SphereGeometry(0.055, 12, 10), bulb, x, yTop - drop - 0.09, z, false));
    const l = new PointLight(0xffc98a, 0, 5.5, 1.7);
    l.position.set(x, yTop - drop - 0.2, z + 0.25);
    house.add(l);
    lamps[id] = l;
  };
  pendant('pantry', 1.9, F1 - SL, 0.3, 0.15, amber);
  pendant('hall', -0.1, F1 - SL, 0.26, 0.25, pineLight);
  pendant('bath', -0.62, F2 - SL, 0.24, 0.25, white);
  pendant('bed', 1.9, F2 - SL, 0.3, 0.15, amber);
  pendant('cellar', 1.6, -SL, 0.22, 0.2, null);
  add(mesh(rbox(0.9, 0.05, 0.12, 0.02), bulb, -2.4, 1.86, 0.1, false));
  { const l = new PointLight(0xfff0d8, 0, 5.5, 1.7); l.position.set(-2.4, 1.6, 0.35); house.add(l); lamps.garage = l; }

  /** A cupboard against the back wall. Returns the hinge groups of its doors. */
  const cupboard = (cx: number, y0: number, w: number, h: number, d: number, shelves: number[], doors: 1 | 2, doorMat: any, body: any = cab, hingeLeft = false) => {
    const z0 = ZB + 0.02, zf = z0 + d;
    span(cx - w / 2, cx + w / 2, y0, y0 + h, z0, z0 + 0.02, cabIn);
    span(cx - w / 2, cx - w / 2 + 0.03, y0, y0 + h, z0, zf, body); span(cx + w / 2 - 0.03, cx + w / 2, y0, y0 + h, z0, zf, body);
    span(cx - w / 2, cx + w / 2, y0 + h - 0.03, y0 + h, z0, zf, body);
    for (const s of shelves) span(cx - w / 2 + 0.03, cx + w / 2 - 0.03, y0 + s - 0.025, y0 + s, z0 + 0.02, zf - 0.02, cabIn);
    const hinges: Group[] = [];
    const dw = w / doors;
    for (let i = 0; i < doors; i++) {
      const left = doors === 2 ? i === 0 : hingeLeft;
      const hg = new Group();
      hg.position.set(left ? cx - w / 2 : cx + w / 2, y0 + h / 2, zf + 0.015);
      const s = left ? 1 : -1;
      hg.add(mesh(rbox(dw - 0.012, h - 0.012, 0.03, 0.012), doorMat, s * dw / 2, 0, 0));
      hg.add(mesh(cyl(0.012, Math.min(0.22, h * 0.3), 0.012, 8), brass, s * (dw - 0.07), 0, 0.03, false));
      house.add(hg);
      hinges.push(hg);
    }
    return hinges;
  };

  // kitchen: the larder cupboard, a counter under the window
  const larder = cupboard(1.05, 0, 1.1, 1.96, 0.5, [0.085, 0.56, 1.03, 1.5], 2, doorMats.pantry);
  for (const [x, c] of [[0.78, amber], [1.02, white], [1.28, pineLight]] as const) { // jars on the top shelf
    add(mesh(cyl(0.085, 0.24), bottle, x, 1.62, -0.66)); add(mesh(cyl(0.08, 0.15), c, x, 1.58, -0.66, false)); add(mesh(cyl(0.09, 0.035), wood, x, 1.755, -0.66, false));
  }
  add(mesh(rbox(1.26, 0.86, 0.52, 0.02), cab, 2.4, 0.43, ZB + 0.28));
  for (const x of [2.09, 2.71]) { add(mesh(rbox(0.58, 0.7, 0.02, 0.012), pineLight, x, 0.45, ZB + 0.55, false)); add(mesh(cyl(0.012, 0.16, 0.012, 8), brass, x + (x < 2.4 ? 0.21 : -0.21), 0.6, ZB + 0.57, false)); }
  add(mesh(rbox(1.32, 0.05, 0.6, 0.015), wood, 2.4, 0.885, ZB + 0.31));
  add(mesh(rbox(0.46, 0.02, 0.34, 0.03), steel, 2.62, 0.915, ZB + 0.31, false)); add(mesh(rbox(0.38, 0.02, 0.26, 0.03), dark, 2.62, 0.918, ZB + 0.31, false));
  add(mesh(cyl(0.016, 0.2, 0.016, 8), steel, 2.62, 1.01, ZB + 0.1, false)); add(mesh(rbox(0.03, 0.03, 0.16, 0.012), steel, 2.62, 1.1, ZB + 0.17, false));
  add(mesh(cyl(0.1, 0.17, 0.085), amber, 2.05, 1.0, ZB + 0.3)); add(mesh(cyl(0.03, 0.03, 0.03, 10), dark, 2.05, 1.1, ZB + 0.3, false));
  { const h = mesh(new TorusGeometry(0.07, 0.014, 6, 14, Math.PI), dark, 2.14, 1.0, ZB + 0.3, false); h.rotation.z = -Math.PI / 2; add(h); }
  add(mesh(rbox(1.5, 0.012, 0.9, 0.006), std(0xc9ddd4, 0.95), 1.9, 0.022, 0.3, false)); // rug

  // hall: the cupboard, coats, the front door standing open and the go-bag beside it
  const hallDoor = cupboard(-0.76, 0, 0.64, 1.92, 0.42, [0.085, 0.64, 1.17, 1.56], 1, doorMats.hall, cab, true)[0];
  for (const x of [-0.88, -0.64]) add(mesh(rbox(0.16, 0.22, 0.3, 0.05), dark, x, 0.2, -0.7)); // boots
  add(mesh(rbox(0.36, 0.2, 0.26, 0.02), kraft, -0.76, 1.67, -0.7));
  add(mesh(rbox(0.56, 0.07, 0.03, 0.012), wood, -0.05, 1.6, ZB + 0.035, false));
  for (const x of [-0.24, -0.05, 0.14]) { const p = mesh(cyl(0.014, 0.09, 0.014, 8), brass, x, 1.6, ZB + 0.09, false); p.rotation.x = Math.PI / 2; add(p); }
  add(mesh(rbox(0.3, 0.62, 0.1, 0.06), amber, -0.2, 1.28, ZB + 0.12)); add(mesh(rbox(0.11, 0.5, 0.08, 0.04), pineLight, 0.14, 1.33, ZB + 0.11));
  for (const x of [-0.5, 0.27]) span(x - 0.035, x + 0.035, 0, 1.97, ZF - 0.09, ZF, trim);
  span(-0.535, 0.305, 1.9, 1.98, ZF - 0.09, ZF, trim);
  {
    const hg = new Group();
    hg.position.set(0.235, 0, ZF - 0.05);
    hg.rotation.y = -1.25;
    hg.add(mesh(rbox(0.7, 1.86, 0.05, 0.012), pine, -0.35, 0.94, 0));
    for (const z of [-0.03, 0.03]) { hg.add(mesh(rbox(0.36, 0.42, 0.012, 0.03), glass, -0.35, 1.45, z, false)); hg.add(mesh(new SphereGeometry(0.035, 12, 10), brass, -0.62, 0.92, z * 1.6, false)); }
    for (const z of [-0.028, 0.028]) hg.add(mesh(rbox(0.5, 0.56, 0.008, 0.02), std(0x0b4a3e, 0.6), -0.35, 0.56, z, false));
    house.add(hg);
  }
  add(mesh(rbox(0.6, 0.02, 0.4, 0.008), std(0x9b8a6c, 1), -0.12, 0.025, 0.66, false)); // doormat
  const bag = new Group();
  {
    const fab = std(0x285446, 0.9), fabD = std(0x1f443a, 0.9), web = std(0x13211d, 0.8);
    bag.add(mesh(rbox(0.42, 0.56, 0.3, 0.1), fab, 0, 0.28, 0));
    bag.add(mesh(rbox(0.44, 0.17, 0.33, 0.08), fabD, 0, 0.54, 0.005));
    bag.add(mesh(rbox(0.3, 0.26, 0.09, 0.04), fabD, 0, 0.2, 0.16));
    for (const s of [-1, 1]) {
      bag.add(mesh(rbox(0.1, 0.24, 0.16, 0.04), fabD, s * 0.23, 0.18, 0.02));
      bag.add(mesh(rbox(0.035, 0.24, 0.012, 0.005), web, s * 0.1, 0.42, 0.158, false));
      bag.add(mesh(rbox(0.05, 0.04, 0.02, 0.006), dark, s * 0.1, 0.33, 0.165, false));
    }
    bag.add(mesh(rbox(0.11, 0.022, 0.012, 0.004), amber, 0, 0.25, 0.21, false));
    const loop = mesh(new TorusGeometry(0.06, 0.013, 6, 14, Math.PI), web, 0, 0.62, -0.08, false);
    bag.add(loop);
    bag.add(mesh(new SphereGeometry(0.42, 8, 6), hitMat, 0, 0.3, 0, false));
    bag.position.set(-0.2, 0.015, 0.32);
    bag.rotation.y = 0.25;
    bag.userData.bag = true;
    house.add(bag);
  }

  // bathroom: a mirrored cabinet over the basin, a bath under the window
  const bathDoors = cupboard(0.15, F1 + 1.22, 0.92, 0.62, 0.2, [0.03, 0.33], 2, doorMats.bath, white);
  add(mesh(rbox(0.86, 0.78, 0.42, 0.02), cab, 0.15, F1 + 0.39, ZB + 0.23));
  for (const x of [-0.06, 0.36]) { add(mesh(rbox(0.4, 0.64, 0.02, 0.012), pineLight, x, F1 + 0.4, ZB + 0.45, false)); add(mesh(cyl(0.012, 0.14, 0.012, 8), brass, x + (x < 0.15 ? 0.14 : -0.14), F1 + 0.55, ZB + 0.47, false)); }
  add(mesh(rbox(0.92, 0.09, 0.48, 0.03), white, 0.15, F1 + 0.82, ZB + 0.25)); add(mesh(rbox(0.5, 0.02, 0.28, 0.06), std(0xdfe7e6, 0.3), 0.15, F1 + 0.862, ZB + 0.27, false));
  add(mesh(cyl(0.016, 0.16, 0.016, 8), steel, 0.15, F1 + 0.94, ZB + 0.08, false)); add(mesh(rbox(0.03, 0.03, 0.14, 0.012), steel, 0.15, F1 + 1.01, ZB + 0.14, false));
  add(mesh(rbox(0.7, 0.5, 1.5, 0.1), white, HL + 0.4, F1 + 0.26, -0.12)); add(mesh(rbox(0.56, 0.02, 1.36, 0.08), std(0xcfe6ea, 0.2), HL + 0.4, F1 + 0.505, -0.12, false));
  add(mesh(cyl(0.016, 0.2, 0.016, 8), steel, HL + 0.4, F1 + 0.6, ZB + 0.12, false));
  add(mesh(rbox(0.3, 0.42, 0.04, 0.02), pineLight, -0.2, F1 + 0.95, ZB + 0.06));
  add(mesh(rbox(0.7, 0.012, 0.45, 0.006), std(0xbcd9d0, 0.95), 0.15, F1 + 0.022, 0.2, false));

  // bedroom and attic: lived in, nothing to log
  add(mesh(rbox(1.7, 0.24, 0.92, 0.03), woodDark, 2.2, F1 + 0.2, ZB + 0.5)); add(mesh(rbox(0.07, 0.8, 0.96, 0.03), woodDark, 3.04, F1 + 0.42, ZB + 0.5));
  add(mesh(rbox(1.62, 0.18, 0.86, 0.07), white, 2.19, F1 + 0.4, ZB + 0.5)); add(mesh(rbox(1.0, 0.2, 0.9, 0.08), pineLight, 1.86, F1 + 0.41, ZB + 0.5));
  add(mesh(rbox(0.3, 0.12, 0.56, 0.06), white, 2.8, F1 + 0.52, ZB + 0.5));
  add(mesh(rbox(0.4, 0.5, 0.36, 0.02), wood, 1.02, F1 + 0.25, ZB + 0.22)); add(mesh(cyl(0.06, 0.2, 0.03), amber, 1.02, F1 + 0.62, ZB + 0.22)); add(mesh(cyl(0.012, 0.12, 0.012, 6), dark, 1.02, F1 + 0.56, ZB + 0.22, false));
  add(mesh(rbox(1.3, 0.012, 0.7, 0.006), std(0xe7c9a0, 0.95), 1.9, F1 + 0.022, 0.4, false));
  add(mesh(rbox(0.6, 0.4, 0.5, 0.02), kraft, 0.2, F2 + 0.2, -0.45)); add(mesh(rbox(0.45, 0.32, 0.4, 0.02), kraft, 0.26, F2 + 0.56, -0.47)); add(mesh(rbox(0.7, 0.45, 0.24, 0.05), woodDark, 1.5, F2 + 0.23, -0.6));
  add(mesh(rbox(0.5, 0.36, 0.45, 0.02), kraft, 2.0, F2 + 0.18, -0.2));

  /** Steel shelving: four posts, shelves, a brace. */
  const rack = (x0: number, x1: number, y0: number, h: number, d: number, shelves: number[], mat: any) => {
    const z0 = ZB + 0.05, z1 = z0 + d;
    for (const x of [x0, x1 - 0.04]) for (const z of [z0, z1 - 0.04]) span(x, x + 0.04, y0, y0 + h, z, z + 0.04, mat);
    for (const s of shelves) { span(x0, x1, y0 + s - 0.03, y0 + s, z0, z1, mat); span(x0, x1, y0 + s - 0.07, y0 + s - 0.03, z1 - 0.02, z1, mat, house, false); }
    const br = mesh(new BoxGeometry(Math.hypot(x1 - x0, h * 0.5), 0.025, 0.012), mat, (x0 + x1) / 2, y0 + h * 0.62, z0 + 0.006, false);
    br.rotation.z = Math.atan2(h * 0.5, x1 - x0);
    house.add(br);
  };
  // garage: shelving, a ladder, a toolbox, paint
  rack(-3.38, -2.02, 0, 1.75, 0.46, [0.13, 0.76, 1.36], steel);
  for (const [x, c] of [[-3.15, white], [-2.9, amber], [-2.3, pineLight]] as const) { add(mesh(cyl(0.1, 0.2), steel, x, 1.46, -0.67)); add(mesh(cyl(0.103, 0.1), c, x, 1.45, -0.67, false)); }
  add(mesh(rbox(0.3, 0.2, 0.3, 0.02), kraft, -2.6, 1.46, -0.67));
  { // ladder leaning on the house wall
    const g = new Group();
    for (const z of [-0.17, 0.17]) g.add(mesh(rbox(0.045, 1.7, 0.03, 0.01), wood, 0, 0.85, z));
    for (let i = 0; i < 6; i++) g.add(mesh(rbox(0.03, 0.03, 0.34, 0.008), wood, 0, 0.2 + i * 0.27, 0));
    g.position.set(-1.72, 0.015, -0.55);
    g.rotation.z = -0.24;
    house.add(g);
  }
  add(mesh(rbox(0.46, 0.2, 0.22, 0.03), amber, -1.75, 0.115, 0.2)); add(mesh(rbox(0.46, 0.05, 0.23, 0.02), dark, -1.75, 0.235, 0.2)); add(mesh(rbox(0.2, 0.03, 0.03, 0.01), steel, -1.75, 0.28, 0.2, false));
  // cellar: the steel rack, the hot-water tank
  rack(0.98, 2.98, CY, 1.72, 0.5, [0.14, 0.82, 1.42], doorMats.cellar);
  add(mesh(cyl(0.21, 1.1), white, 0.66, CY + 0.72, -0.62)); add(mesh(new SphereGeometry(0.21, 16, 10), white, 0.66, CY + 1.27, -0.62)); add(mesh(cyl(0.02, 0.5, 0.02, 8), brass, 0.66, CY + 1.68, -0.62, false));
  add(mesh(cyl(0.16, 0.14, 0.16, 12), dark, 0.66, CY + 0.1, -0.62));
  { // a crate of jars and a sack on the rack
    add(mesh(rbox(0.6, 0.2, 0.36, 0.015), wood, 1.45, CY + 1.52, -0.66));
    for (let i = 0; i < 3; i++) { add(mesh(cyl(0.075, 0.2), bottle, 1.27 + i * 0.18, CY + 1.62, -0.66)); add(mesh(cyl(0.08, 0.03), amber, 1.27 + i * 0.18, CY + 1.735, -0.66, false)); }
    add(mesh(rbox(0.5, 0.3, 0.34, 0.12), kraft, 2.55, CY + 1.57, -0.66));
    add(mesh(rbox(0.42, 0.34, 0.34, 0.02), kraft, 2.6, CY + 0.31, -0.66)); add(mesh(rbox(0.44, 0.03, 0.06, 0.008), paper, 2.6, CY + 0.36, -0.485, false));
    add(mesh(rbox(0.5, 0.26, 0.34, 0.1), kraft, 1.42, CY + 0.95, -0.66));
  }
  // garden
  add(mesh(cyl(0.09, 1.5, 0.06, 8), woodDark, -2.9, 0.7, ZB - 0.45));
  for (const [x, y, z, r, c] of [[-2.9, 3.1, ZB - 0.45, 0.85, 0x3f8069], [-3.4, 2.5, ZB - 0.4, 0.6, 0x35705c], [-2.4, 2.65, ZB - 0.5, 0.62, 0x4a8d74]] as const) add(mesh(new IcosahedronGeometry(r, 2), std(c, 1), x, y, z));
  for (const [x, z, r] of [[R + 0.45, 0.2, 0.3], [R + 0.5, -0.4, 0.22], [GL - 0.45, 0.45, 0.26]] as const) add(mesh(new IcosahedronGeometry(r, 2), std(0x4a8d74, 1), x, r * 0.6, z));

  // ---- supplies
  const tin = (g: Group, x: number, y: number, z: number, col: number, r = 0.085, h = 0.12) => {
    g.add(mesh(cyl(r, h), steel, x, y + h / 2, z)); g.add(mesh(cyl(r + 0.003, h * 0.68), std(col, 0.75), x, y + h / 2, z, false));
  };
  const build: Record<string, (g: Group) => void> = {
    water(g) { // a six-pack of 1.5 L bottles
      for (let i = 0; i < 6; i++) {
        const x = ((i % 3) - 1) * 0.125, z = i < 3 ? -0.063 : 0.063;
        g.add(mesh(cyl(0.056, 0.27, 0.056, 14), bottle, x, 0.135, z)); g.add(mesh(cyl(0.056, 0.06, 0.026, 14), bottle, x, 0.3, z, false));
        g.add(mesh(cyl(0.028, 0.035, 0.028, 10), std(0x2f7fb0, 0.5), x, 0.345, z, false)); g.add(mesh(cyl(0.058, 0.08, 0.058, 14), std(0x3c8fc0, 0.7), x, 0.16, z, false));
      }
    },
    tins(g) {
      tin(g, -0.19, 0, 0, 0xf4d29c); tin(g, 0, 0, 0, 0x8fcfbe); tin(g, 0.19, 0, 0, 0xe9916a);
      tin(g, -0.095, 0.122, 0, 0x8fcfbe); tin(g, 0.095, 0.122, 0, 0xf4d29c); tin(g, 0, 0.244, 0, 0xe9916a);
    },
    pasta(g) {
      g.add(mesh(rbox(0.2, 0.32, 0.1, 0.012), std(0x3c5b78, 0.8), -0.22, 0.16, 0)); g.add(mesh(rbox(0.12, 0.12, 0.012, 0.02), std(0xf4d29c, 0.8), -0.22, 0.17, 0.05, false));
      g.add(mesh(cyl(0.085, 0.26), bottle, 0.02, 0.13, 0)); g.add(mesh(cyl(0.08, 0.2), paper, 0.02, 0.105, 0, false)); g.add(mesh(cyl(0.09, 0.035), wood, 0.02, 0.275, 0, false));
      g.add(mesh(rbox(0.2, 0.28, 0.12, 0.05), kraft, 0.26, 0.14, 0)); g.add(mesh(rbox(0.14, 0.08, 0.012, 0.01), pine, 0.26, 0.14, 0.06, false));
    },
    jerricans(g) {
      for (const x of [-0.19, 0.19]) {
        const blue = std(0x3c6f93, 0.6);
        g.add(mesh(rbox(0.32, 0.4, 0.2, 0.05), blue, x, 0.2, 0));
        g.add(mesh(rbox(0.2, 0.05, 0.08, 0.02), blue, x - 0.02, 0.44, 0)); g.add(mesh(rbox(0.04, 0.06, 0.08, 0.015), blue, x - 0.11, 0.41, 0, false));
        g.add(mesh(cyl(0.04, 0.05, 0.04, 12), amber, x + 0.11, 0.425, 0, false));
        const xm = std(0x335f80, 0.6);
        for (const r of [-0.6, 0.6]) { const b = mesh(rbox(0.26, 0.025, 0.012, 0.004), xm, x, 0.19, 0.101, false); b.rotation.z = r; g.add(b); }
      }
    },
    buckets(g) {
      for (const x of [-0.19, 0.19]) {
        g.add(mesh(cyl(0.14, 0.32, 0.165), white, x, 0.16, 0)); g.add(mesh(cyl(0.175, 0.035), pine, x, 0.335, 0));
        g.add(mesh(rbox(0.16, 0.12, 0.012, 0.01), x < 0 ? amber : pineLight, x, 0.17, 0.153, false));
        const h = mesh(new TorusGeometry(0.16, 0.007, 5, 20, Math.PI), steel, x, 0.27, 0.01, false); h.rotation.x = 1.15; g.add(h);
      }
    },
    stove(g) {
      g.add(mesh(cyl(0.16, 0.16), amber, -0.12, 0.08, 0)); g.add(mesh(cyl(0.16, 0.06, 0.08), amber, -0.12, 0.19, 0)); g.add(mesh(cyl(0.163, 0.07), pine, -0.12, 0.08, 0, false));
      g.add(mesh(cyl(0.04, 0.05, 0.04, 12), dark, -0.12, 0.24, 0)); g.add(mesh(cyl(0.028, 0.08, 0.028, 10), steel, -0.12, 0.3, 0)); g.add(mesh(cyl(0.07, 0.04, 0.04), steel, -0.12, 0.355, 0));
      for (let i = 0; i < 3; i++) { const arm = mesh(rbox(0.14, 0.015, 0.025, 0.005), steel, -0.12, 0.385, 0, false); arm.rotation.y = (i * TAU) / 3; arm.translateX(0.07); g.add(arm); }
      g.add(mesh(cyl(0.13, 0.15), amber, 0.24, 0.075, 0.02)); g.add(mesh(cyl(0.13, 0.05, 0.06), amber, 0.24, 0.175, 0.02)); g.add(mesh(cyl(0.133, 0.065), pine, 0.24, 0.075, 0.02, false));
      g.add(mesh(cyl(0.03, 0.04, 0.03, 10), dark, 0.24, 0.215, 0.02, false));
    },
    dog(g) {
      g.add(mesh(rbox(0.42, 0.52, 0.2, 0.07), kraft, 0, 0.26, 0)); g.add(mesh(rbox(0.4, 0.05, 0.04, 0.012), std(0xc4ae86, 0.95), 0, 0.53, 0));
      const d = mesh(cyl(0.13, 0.014, 0.13, 24), pine, 0, 0.25, 0.101, false); d.rotation.x = Math.PI / 2; g.add(d);
      const paw = std(0xf4eed3, 0.8);
      const pad = (x: number, y: number, r: number) => { const p = mesh(new SphereGeometry(r, 10, 8), paw, x, y, 0.108, false); p.scale.z = 0.3; return p; };
      g.add(pad(0, 0.22, 0.05), pad(-0.06, 0.29, 0.025), pad(0, 0.315, 0.025), pad(0.06, 0.29, 0.025));
    },
    meds(g) {
      g.add(mesh(cyl(0.07, 0.2, 0.07, 14), std(0xd98a3a, 0.35, 0, { transparent: true, opacity: 0.85 }), -0.17, 0.1, 0)); g.add(mesh(cyl(0.075, 0.06, 0.075, 14), white, -0.17, 0.23, 0)); g.add(mesh(rbox(0.1, 0.09, 0.012, 0.01), paper, -0.17, 0.1, 0.066, false));
      g.add(mesh(rbox(0.24, 0.3, 0.1, 0.012), white, 0.1, 0.15, 0)); g.add(mesh(rbox(0.24, 0.07, 0.102, 0.008), pineLight, 0.1, 0.2, 0, false));
      g.add(mesh(rbox(0.2, 0.22, 0.09, 0.012), white, 0.33, 0.11, 0.01)); g.add(mesh(rbox(0.2, 0.05, 0.092, 0.008), amber, 0.33, 0.07, 0.01, false));
    },
    aid(g) {
      g.add(mesh(rbox(0.5, 0.34, 0.16, 0.06), white, 0, 0.17, 0));
      const cross = std(0x13896f, 0.6);
      g.add(mesh(rbox(0.18, 0.055, 0.02, 0.008), cross, 0, 0.17, 0.082, false), mesh(rbox(0.055, 0.18, 0.02, 0.008), cross, 0, 0.17, 0.082, false));
      g.add(mesh(rbox(0.46, 0.012, 0.166, 0.006), grey, 0, 0.27, 0, false)); g.add(mesh(rbox(0.15, 0.03, 0.05, 0.012), dark, 0, 0.35, 0));
    },
    pain(g) {
      g.add(mesh(rbox(0.36, 0.2, 0.1, 0.012), white, 0, 0.1, 0)); g.add(mesh(rbox(0.36, 0.06, 0.102, 0.008), std(0xd9584a, 0.7), 0, 0.14, 0, false));
      g.add(mesh(rbox(0.34, 0.18, 0.1, 0.012), white, 0.02, 0.29, 0.005)); g.add(mesh(rbox(0.34, 0.05, 0.102, 0.008), std(0x3c8fc0, 0.7), 0.02, 0.26, 0.005, false));
    },
    radio(g) {
      g.add(mesh(rbox(0.5, 0.3, 0.16, 0.05), pineLight, 0, 0.15, 0));
      const sp = mesh(cyl(0.095, 0.02, 0.095, 20), dark, -0.12, 0.15, 0.082, false); sp.rotation.x = Math.PI / 2; g.add(sp);
      const kn = mesh(cyl(0.045, 0.03, 0.045, 16), amber, 0.12, 0.2, 0.086, false); kn.rotation.x = Math.PI / 2; g.add(kn);
      g.add(mesh(rbox(0.15, 0.02, 0.02, 0.005), amber, 0.12, 0.08, 0.082, false));
      const ant = mesh(cyl(0.008, 0.3, 0.006, 6), steel, -0.2, 0.42, -0.04, false); ant.rotation.z = 0.3; g.add(ant);
      g.add(mesh(rbox(0.04, 0.04, 0.1, 0.01), grey, 0.27, 0.16, 0)); g.add(mesh(cyl(0.025, 0.05, 0.025, 10), dark, 0.29, 0.2, 0.04));
    },
    torch(g) {
      const t = new Group();
      t.add(mesh(cyl(0.045, 0.26, 0.045, 14), dark, 0, 0, 0)); t.add(mesh(cyl(0.045, 0.09, 0.075, 14), dark, 0, 0.17, 0)); t.add(mesh(cyl(0.07, 0.015, 0.07, 14), bulb, 0, 0.22, 0, false));
      t.add(mesh(rbox(0.03, 0.05, 0.02, 0.006), amber, 0, 0.02, 0.045, false));
      t.rotation.z = Math.PI / 2; t.position.set(-0.05, 0.08, 0.03);
      g.add(t);
      for (let i = 0; i < 4; i++) { const x = 0.1 + (i % 2) * 0.08, z = -0.09 + (i > 1 ? 0.08 : 0) - 0.02; g.add(mesh(cyl(0.032, 0.16, 0.032, 10), amber, x, 0.22, z)); g.add(mesh(cyl(0.033, 0.04, 0.033, 10), dark, x, 0.29, z, false)); }
      g.add(mesh(rbox(0.3, 0.14, 0.2, 0.02), kraft, 0.1, 0.07, -0.07));
    },
  };
  type Item = { id: string; place: PlaceId; grp: Group; inner: Group; home: Vector3; s: number; sel: number; hov: number; mark: Mesh | null; spin: number };
  const layoutOf: [string, PlaceId, number, number, number, number][] = [
    ['water', 'pantry', 1.05, 0.085, -0.62, 1.18], ['tins', 'pantry', 1.05, 0.56, -0.62, 1.12], ['pasta', 'pantry', 1.03, 1.03, -0.62, 1.15],
    ['jerricans', 'cellar', 1.75, CY + 0.14, -0.64, 1.2], ['buckets', 'cellar', 2.3, CY + 0.82, -0.64, 1.2],
    ['dog', 'garage', -2.7, 0.13, -0.66, 1.0], ['stove', 'garage', -2.72, 0.76, -0.66, 1.15],
    ['meds', 'bath', -0.04, F1 + 1.55, -0.82, 0.5], ['pain', 'bath', 0.38, F1 + 1.55, -0.82, 0.5], ['aid', 'bath', 0.15, F1 + 1.25, -0.82, 0.62],
    ['torch', 'hall', -0.78, 0.64, -0.68, 0.95], ['radio', 'hall', -0.76, 1.17, -0.68, 0.92],
  ];
  const items: Record<string, Item> = {};
  for (const [id, place, x, y, z, s] of layoutOf) {
    const grp = new Group(), inner = new Group();
    build[id](inner);
    grp.add(inner);
    grp.add(mesh(new SphereGeometry(0.3, 8, 6), hitMat, 0, 0.2, 0, false)); // a generous tap target
    grp.position.set(x, y, z);
    grp.scale.setScalar(s);
    grp.userData.item = id;
    house.add(grp);
    items[id] = { id, place, grp, inner, home: V(x, y, z), s, sel: 0, hov: 0, mark: null, spin: 0 };
  }

  // ---- places: what a tap on each room means, how the view frames it, and a marker to show it can be opened
  const PLACES: PlaceId[] = ['pantry', 'cellar', 'garage', 'bath', 'hall'];
  type Frame = { c: Vector3; w: number; h: number; yaw: number; pitch: number };
  const HOME: Frame = { c: V(-0.3, 2.25, 0), w: 8.8, h: 9.1, yaw: -0.3, pitch: 0.2 };
  const FOCUS: Record<PlaceId, Frame> = {
    pantry: { c: V(1.3, 1.02, -0.2), w: 2.9, h: 2.5, yaw: -0.2, pitch: 0.16 },
    cellar: { c: V(1.85, -1.1, -0.2), w: 3.1, h: 2.3, yaw: -0.16, pitch: 0.2 },
    garage: { c: V(-2.4, 0.98, -0.1), w: 3.0, h: 2.6, yaw: 0.2, pitch: 0.16 },
    bath: { c: V(0.12, F1 + 1.28, -0.4), w: 2.05, h: 1.85, yaw: -0.14, pitch: 0.12 },
    hall: { c: V(-0.55, 1.02, -0.2), w: 2.2, h: 2.5, yaw: 0.08, pitch: 0.16 },
  };
  const roomBox: Record<PlaceId, [number, number, number, number]> = {
    pantry: [HX, R, 0, F1 - SL], cellar: [HX, R, CY, -SL], garage: [GL, GR, 0, DOOR_H], bath: [HL, UX, F1, F2 - SL], hall: [HL, HX, 0, F1 - SL],
  };
  const rooms: Mesh[] = [];
  const accent = new Color(o.theme === 'dark' ? 0x6fcdb5 : 0x0f5c4d);
  const markMat = new MeshBasicMaterial({ color: accent });
  const ringMat = new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9 });
  const spotMat = new MeshBasicMaterial({ color: 0xffffff });
  const spotAt: Record<PlaceId, [number, number, number]> = {
    pantry: [1.05, 1.1, -0.36], cellar: [1.98, CY + 1.05, -0.3], garage: [(GL + GR) / 2, 0.95, ZF + 0.06], bath: [0.15, F1 + 1.53, -0.68], hall: [-0.76, 1.1, -0.44],
  };
  const spots = {} as Record<PlaceId, Group>;
  const frames = {} as Record<PlaceId, { grp: Group; mat: MeshBasicMaterial }>;
  for (const id of PLACES) {
    const [x0, x1, y0, y1] = roomBox[id];
    const hit = mesh(new BoxGeometry(x1 - x0, y1 - y0, ZF - ZB), hitMat, (x0 + x1) / 2, (y0 + y1) / 2, 0, false);
    hit.receiveShadow = false;
    hit.userData.place = id;
    house.add(hit);
    rooms.push(hit);
    const s = new Group(); // a dot in a ring, always facing the viewer
    s.add(new Mesh(new TorusGeometry(0.135, 0.03, 8, 32), spotMat), new Mesh(new SphereGeometry(0.125, 16, 12), markMat).translateZ(-0.03), new Mesh(new SphereGeometry(0.042, 10, 8), spotMat).translateZ(0.1));
    s.position.set(...spotAt[id]);
    house.add(s);
    spots[id] = s;
    const mat = new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0 }); // outline of the room, shown under the pointer
    const grp = new Group(), t = 0.035, z = ZF + 0.01;
    for (const [a, b, c, d] of [[x0, x1, y0, y0 + t], [x0, x1, y1 - t, y1], [x0, x0 + t, y0, y1], [x1 - t, x1, y0, y1]]) grp.add(new Mesh(new BoxGeometry(b - a, d - c, 0.02), mat).translateX((a + b) / 2).translateY((c + d) / 2).translateZ(z));
    grp.visible = false;
    house.add(grp);
    frames[id] = { grp, mat };
  }
  const selRing = new Mesh(new TorusGeometry(0.36, 0.012, 6, 48), ringMat);
  selRing.visible = false;
  house.add(selRing);

  // ---- state
  const YAW_MAX = 0.62, PITCH_MIN = 0.03, PITCH_MAX = 0.5, ZOOM_MIN = 0.9, ZOOM_MAX = 1.8;
  const pk = { pantry: 0, cellar: 0, garage: 0, bath: 0, hall: 0 } as Record<PlaceId, number>;
  let openId: PlaceId | null = null, selId: string | null = null, hoverPlace: PlaceId | null = null, hintPlace: PlaceId | null = null, hoverItem: string | null = null, hoverBag = false;
  let yaw = HOME.yaw + (o.still ? 0 : 0.5), yawT = HOME.yaw, yawV = 0, pitch = HOME.pitch, pitchT = HOME.pitch, zoom = 1, zoomT = 1, scrollYaw = 0, scrollYawT = 0;
  let fk = 0; // 0 the whole house, 1 the open place
  let from: Frame = HOME, to: Frame = HOME;
  let aspect = 1, dragging = false, focusing = !o.still;
  const focusC = V().copy(HOME.c), camQ = new Quaternion(), tmp = V();
  let theme: { lamp: number; lampOpen: number };

  const applyPlace = (id: PlaceId, k: number) => {
    if (id === 'pantry') { const a = 1.95 * back(smooth(0, 1, k)); larder[0].rotation.y = -a; larder[1].rotation.y = a; }
    else if (id === 'bath') { const a = 1.8 * back(smooth(0, 1, k)); bathDoors[0].rotation.y = -a; bathDoors[1].rotation.y = a; }
    else if (id === 'hall') hallDoor.rotation.y = -1.5 * back(smooth(0, 1, k));
    else if (id === 'garage') {
      const n = panels.length, ph = DOOR_H / n, travel = ease(k) * (DOOR_H - 0.12);
      panels.forEach((p, i) => { // each panel rides up the track and turns onto the ceiling
        const d = i * ph + ph / 2 + travel, over = d - (DOOR_H - 0.06);
        const t = smooth(-0.16, 0.16, over);
        p.position.set((GL + GR) / 2, Math.min(d, DOOR_H - 0.06) + t * 0.02, ZF - 0.05 - Math.max(0, over) - t * 0.02);
        p.rotation.x = -t * Math.PI / 2;
      });
    }
  };
  PLACES.forEach((id) => applyPlace(id, 0));

  // ---- render loop: on demand, continuous only while something moves
  type Tween = { t0: number; dur: number; fn: (k: number) => void; done?: () => void };
  const tweens: Tween[] = [];
  let raf = 0, visible = true, last = 0;
  const tween = (dur: number, fn: (k: number) => void, done?: () => void, delay = 0) => { tweens.push({ t0: performance.now() + delay, dur, fn, done }); invalidate(); };
  const invalidate = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const fit = (f: Frame) => Math.min((VIS_H * aspect) / f.w, VIS_H / f.h);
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

    // view: inertia after a drag, soft limits, then everything eases to its target
    if (!dragging && Math.abs(yawV) > 0.002) { yawT += yawV * dt; yawV *= Math.exp(-dt * 3.6); busy = true; } else if (!dragging) yawV = 0;
    if (!dragging) {
      const y = clamp(yawT, -YAW_MAX, YAW_MAX);
      if (y !== yawT) { yawT += (y - yawT) * Math.min(1, dt * 9); yawV *= 0.8; busy = true; }
      pitchT += (clamp(pitchT, PITCH_MIN, PITCH_MAX) - pitchT) * Math.min(1, dt * 10);
    }
    const f = 1 - Math.exp(-dt * (focusing ? 4 : 16));
    yaw += (yawT - yaw) * f; pitch += (pitchT - pitch) * f; zoom += (zoomT - zoom) * (1 - Math.exp(-dt * 10)); scrollYaw += (scrollYawT - scrollYaw) * (1 - Math.exp(-dt * 6));
    const fkT = openId ? 1 : 0;
    if (fk !== fkT) { fk = o.still ? fkT : clamp(fk + Math.sign(fkT - fk) * dt / 0.9, 0, 1); busy = true; }
    if (o.still) { yaw = yawT; pitch = pitchT; zoom = zoomT; scrollYaw = 0; }
    if (Math.abs(yawT - yaw) + Math.abs(pitchT - pitch) + Math.abs(zoomT - zoom) + Math.abs(scrollYawT - scrollYaw) > 0.0015) busy = true; else focusing = false;
    const e = ease(fk);
    turn.rotation.y = yaw + scrollYaw * (1 - e);
    tilt.rotation.x = pitch;
    focusC.lerpVectors(from.c, to.c, e);
    house.position.copy(focusC).negate();
    pivot.scale.setScalar(Math.exp(Math.log(fit(from)) + (Math.log(fit(to)) - Math.log(fit(from))) * e) * zoom);
    camQ.setFromEuler(tilt.rotation).multiply(tmpQ.setFromEuler(turn.rotation)).invert();

    // places
    for (const id of PLACES) {
      const goal = openId === id ? 1 : 0;
      if (pk[id] !== goal) {
        pk[id] = o.still ? goal : clamp(pk[id] + Math.sign(goal - pk[id]) * dt / (id === 'garage' ? 1.2 : 0.8), 0, 1);
        applyPlace(id, pk[id]);
        busy = true;
      }
      const hot = (hoverPlace === id || hintPlace === id) && pk[id] < 0.5;
      const glow = hot ? 0.22 : 0, m = doorMats[id], fr = frames[id];
      if (Math.abs(m.emissiveIntensity - glow) > 0.002) { m.emissiveIntensity += (glow - m.emissiveIntensity) * Math.min(1, dt * 12); busy = true; }
      const op = hot ? 0.9 : 0;
      if (Math.abs(fr.mat.opacity - op) > 0.004) { fr.mat.opacity += (op - fr.mat.opacity) * Math.min(1, dt * 12); busy = true; } else fr.mat.opacity = op;
      fr.grp.visible = fr.mat.opacity > 0.01;
      const sp = spots[id], sv = (1 - smooth(0, 0.4, Math.max(pk[id], openId ? fk : 0))) * (hot ? 1.25 : 1);
      sp.visible = sv > 0.01;
      sp.scale.setScalar(Math.max(0.001, sv));
      sp.quaternion.copy(camQ);
    }
    lamps.pantry.intensity = theme.lamp + theme.lampOpen * pk.pantry; lamps.hall.intensity = theme.lamp + theme.lampOpen * pk.hall;
    lamps.bath.intensity = theme.lamp + theme.lampOpen * pk.bath; lamps.garage.intensity = theme.lamp * (0.25 + 0.75 * pk.garage) + theme.lampOpen * pk.garage;
    lamps.cellar.intensity = theme.lamp * 0.5 + (theme.lampOpen + 2.2) * pk.cellar; lamps.bed.intensity = theme.lamp;

    // supplies: the selected one steps forward off its shelf
    for (const id in items) {
      const it = items[id], k = pk[it.place];
      const want = selId === id && k > 0.5 ? 1 : 0, hv = hoverItem === id && k > 0.5 ? 1 : 0;
      it.sel += (want - it.sel) * Math.min(1, dt * 9);
      it.hov += (hv - it.hov) * Math.min(1, dt * 12);
      if (Math.abs(want - it.sel) > 0.004 || Math.abs(hv - it.hov) > 0.004) busy = true;
      it.grp.position.copy(it.home);
      it.grp.position.z += it.sel * 0.26 + it.hov * 0.05;
      it.grp.position.y += it.sel * 0.03;
      it.grp.scale.setScalar(it.s * (1 + it.sel * 0.2 + it.hov * 0.06));
      if (it.sel > 0.5 && !o.still) { it.spin += dt * 0.8; busy = true; } else it.spin *= Math.exp(-dt * 6);
      it.inner.rotation.y = Math.sin(it.spin) * 0.45;
      if (it.mark) it.mark.quaternion.copy(camQ);
    }
    if (selId && items[selId].sel > 0.02) {
      const it = items[selId];
      selRing.visible = true;
      selRing.position.copy(it.grp.position).add(tmp.set(0, 0.2 * it.s, 0.05));
      selRing.quaternion.copy(camQ);
      selRing.scale.setScalar(it.sel * it.s * (it.place === 'bath' ? 1.15 : 1));
      ringMat.opacity = 0.85 * it.sel;
    } else selRing.visible = false;

    renderer.render(scene, camera);
    if (!o.still && visible && !document.hidden && busy) invalidate();
    else if (tweens.length) invalidate();
  }
  const tmpQ = new Quaternion();

  function layout() {
    const r = o.zone.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, r.width < 640 ? 1.75 : 2));
    renderer.setSize(r.width, r.height, false);
    aspect = r.width / r.height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const size = r.width < 420 ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null as any; }
    invalidate();
  }
  new ResizeObserver(layout).observe(o.zone);
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) invalidate(); }).observe(o.zone);
  document.addEventListener('visibilitychange', invalidate);

  // ---- pointer: drag to turn, pinch or ctrl+wheel to zoom, tap to open and pick
  const ray = new Raycaster(), ndc = new Vector2();
  const owner = (n: Object3D | null) => { while (n && !n.userData.item && !n.userData.place && !n.userData.bag) n = n.parent; return n; };
  const pick = (ev: PointerEvent): { item?: string; place?: PlaceId; bag?: boolean } => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (openId && pk[openId] > 0.6) {
      const hit = ray.intersectObjects(Object.values(items).filter((it) => it.place === openId).map((it) => it.grp), true)[0];
      if (hit) return { item: owner(hit.object)!.userData.item };
    }
    if (ray.intersectObject(bag, true).length) return { bag: true };
    const hit = ray.intersectObjects(rooms, false)[0];
    return hit ? { place: hit.object.userData.place } : {};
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
      const hp = h.place && h.place !== openId ? h.place : null, hi = h.item ?? null, hb = !!h.bag;
      if (hp !== hoverPlace || hi !== hoverItem || hb !== hoverBag) { hoverPlace = hp; hoverItem = hi; hoverBag = hb; canvas.style.cursor = hp || hi || hb ? 'pointer' : 'grab'; invalidate(); }
      return;
    }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomT = clamp(zoomT * (d / pinch), ZOOM_MIN, ZOOM_MAX);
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
    const step = dx * 0.0045 * (Math.abs(yawT) > YAW_MAX ? 0.3 : 1); // past the limit the house resists
    yawT = clamp(yawT + step, -YAW_MAX - 0.14, YAW_MAX + 0.14);
    yawV = clamp(yawV * 0.4 + (step / dtm) * 0.6, -2.5, 2.5);
    if (ev.pointerType !== 'touch') pitchT = clamp(pitchT + dy * 0.003, PITCH_MIN - 0.06, PITCH_MAX + 0.08); // on touch, vertical movement belongs to page scrolling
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
      else if (h.bag) o.onBag();
      else if (h.place) { if (h.place !== openId) o.onPlace(h.place); }
      else o.onAway();
    }
    invalidate();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (hoverPlace || hoverItem || hoverBag) { hoverPlace = null; hoverItem = null; hoverBag = false; invalidate(); } });
  canvas.addEventListener('wheel', (ev) => { // plain wheel scrolls the page; pinch on a trackpad arrives as ctrl+wheel
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    zoomT = clamp(zoomT * Math.exp(-ev.deltaY * 0.012), ZOOM_MIN, ZOOM_MAX);
    invalidate();
  }, { passive: false });
  canvas.style.cursor = 'grab';

  // ---- theme: daylight, or evening with the lamps on and the windows lit
  const themes = {
    light: { sky: 0xffffff, gnd: 0xd5ddd8, hemi: 1.5, sun: 0xfff1dc, sunI: 2.9, rim: 0xcfeee4, rimI: 0.8, lamp: 0, lampOpen: 1.6, glass: 0.05, bulb: 0.3, accent: 0x0f5c4d, exp: 1.02 },
    dark: { sky: 0x9fc4ba, gnd: 0x0e1412, hemi: 0.42, sun: 0xbfd9e6, sunI: 0.75, rim: 0x6fcdb5, rimI: 1.3, lamp: 2.6, lampOpen: 3.2, glass: 1.5, bulb: 2.4, accent: 0x6fcdb5, exp: 1.12 },
  };
  let cur = { ...themes[o.theme] };
  const cA = new Color(), cB = new Color();
  const mix = (a: number, b: number, k: number) => cA.set(a).lerp(cB.set(b), k).getHex();
  function applyTheme(v: typeof cur) {
    hemi.color.set(v.sky); hemi.groundColor.set(v.gnd); hemi.intensity = v.hemi;
    sun.color.set(v.sun); sun.intensity = v.sunI; rim.color.set(v.rim); rim.intensity = v.rimI;
    glass.emissiveIntensity = v.glass; bulb.emissiveIntensity = v.bulb;
    renderer.toneMappingExposure = v.exp;
    accent.set(v.accent); markMat.color.copy(accent); ringMat.color.copy(accent);
    for (const id of PLACES) frames[id].mat.color.copy(accent);
    theme = v;
  }
  applyTheme(cur);

  const focus = (v: Frame) => {
    if (dragging) return;
    yawT = v.yaw; pitchT = v.pitch; yawV = 0; zoomT = 1; focusing = true;
  };
  if (o.pose) { openId = o.pose; to = FOCUS[o.pose]; yawT = to.yaw; pitchT = to.pitch; }
  layout();
  requestAnimationFrame(() => requestAnimationFrame(() => { (window as any).__sceneReady = true; }));

  return {
    open(id) {
      if (openId === id) return;
      // start the move from wherever the view is now
      const e = ease(fk), c = V().lerpVectors(from.c, to.c, e), s = Math.exp(Math.log(fit(from)) + (Math.log(fit(to)) - Math.log(fit(from))) * e);
      const here: Frame = { c, w: (VIS_H * aspect) / s, h: VIS_H / s, yaw, pitch };
      openId = id;
      if (selId && (!id || items[selId].place !== id)) selId = null;
      if (id) { from = here; to = FOCUS[id]; fk = 0; focus(to); }
      else { from = HOME; to = here; fk = 1; focus(HOME); }
      invalidate();
    },
    select(id) { selId = id && items[id] ? id : null; invalidate(); },
    hint(id) { hintPlace = id; invalidate(); },
    setTheme(t) {
      const a0 = { ...cur }, b0 = themes[t];
      tween(800, (k) => {
        const e = ease(k), v: any = {};
        for (const key in b0) { const a = (a0 as any)[key], b = (b0 as any)[key]; v[key] = a > 255 || b > 255 ? mix(a, b, e) : a + (b - a) * e; }
        cur = v;
        applyTheme(v);
      });
    },
    view(cmd) {
      focusing = true; yawV = 0;
      if (cmd === 'left') yawT = clamp(yawT + 0.3, -YAW_MAX, YAW_MAX);
      else if (cmd === 'right') yawT = clamp(yawT - 0.3, -YAW_MAX, YAW_MAX);
      else if (cmd === 'in') zoomT = clamp(zoomT * 1.22, ZOOM_MIN, ZOOM_MAX);
      else if (cmd === 'out') zoomT = clamp(zoomT / 1.22, ZOOM_MIN, ZOOM_MAX);
      else { const v = openId ? FOCUS[openId] : HOME; yawT = v.yaw; pitchT = v.pitch; zoomT = 1; }
      invalidate();
    },
    scroll(p) { scrollYawT = (clamp(p, 0, 1) - 0.5) * 0.3; invalidate(); },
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
    log(id) {
      const it = items[id];
      if (!it || it.mark) return null;
      // a tick above the item: a dot in the accent colour with a pale centre
      const mark = new Mesh(new SphereGeometry(0.075, 16, 12), markMat);
      mark.add(mesh(new SphereGeometry(0.028, 10, 8), spotMat, 0, 0, 0.065, false));
      mark.position.set(0.24, 0.42, 0.12);
      mark.scale.setScalar(0.0001);
      it.grp.add(mark);
      it.mark = mark;
      if (o.still) mark.scale.setScalar(1); else tween(420, (k) => mark.scale.setScalar(Math.max(0.0001, back(k))), undefined, 120);
      if (pk[it.place] < 0.5) return null;
      it.grp.updateWorldMatrix(true, false);
      tmp.setFromMatrixPosition(it.grp.matrixWorld).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
    },
  };
}
