import * as THREE from "three";
import { GARDENS, arenaSize, gardenIndex, gardenLevel, LEVELS_PER_GARDEN } from "./config";
import { bake, box, cone, cyl, glossy, matte, mesh, smallSphere, type Part } from "./models";
import { PROP_RADIUS, propGeometry, type PropKind } from "./props";

export interface Collider {
  x: number;
  z: number;
  r: number;
}

type Rand = () => number;

function rng(seed: number): Rand {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* -------------------------------------------------------------- themes --- */

interface Light {
  sky: number;
  sun: number;
  sunPower: number;
  ambient: number;
  ground: number;
  ambientPower: number;
  dir: [number, number, number];
}

interface Decor {
  parts: Part[];
  /** Per square metre */
  density: number;
  tints: number[];
  /** Grouped into patches instead of spread evenly */
  patches?: boolean;
  size?: [number, number];
}

interface Theme {
  /** One light per level spent in this garden */
  lights: [Light, Light];
  field: number;
  texture: (g: CanvasRenderingContext2D, size: number, rand: Rand) => void;
  props: { kind: PropKind; n: number; s: [number, number] }[];
  decor: Decor[];
  picket: Part[];
  pitch: number;
  rail: number;
  bush: Part[];
  tree: Part[];
  drift?: { color: number; fall: number; size: number };
  grip: number;
}

const tuft = (a: number, b: number, h = 0.42): Part[] =>
  [0, 1, 2, 3].map((i) => {
    const t = i * 1.7;
    return {
      geo: new THREE.ConeGeometry(0.05, h, 3),
      color: i % 2 ? a : b,
      p: [Math.cos(t) * 0.1, h * 0.43, Math.sin(t) * 0.1],
      r: [Math.sin(t) * 0.35, 0, -Math.cos(t) * 0.35],
    };
  });

const flower: Part[] = [
  { geo: cyl(0.02, 0.03, 0.4, 5), color: 0x4a9440, p: [0, 0.2, 0] },
  { geo: new THREE.SphereGeometry(0.08, 8, 6), color: 0xffcc33, p: [0, 0.43, 0], s: [1, 0.6, 1] },
  ...[0, 1, 2, 3, 4, 5].map((i): Part => {
    const a = (i / 6) * Math.PI * 2;
    return { geo: new THREE.SphereGeometry(0.085, 6, 5), color: 0xffffff, p: [Math.cos(a) * 0.14, 0.41, Math.sin(a) * 0.14], s: [1, 0.3, 1] };
  }),
];

const sprout: Part[] = [
  { geo: cyl(0.025, 0.035, 0.3, 5), color: 0x79c04a, p: [0, 0.15, 0] },
  ...[-1, 1].map((s): Part => ({ geo: smallSphere, color: 0x5fb542, p: [s * 0.16, 0.32, 0], s: [0.18, 0.04, 0.1], r: [0, 0, s * 0.45] })),
];

const leaf: Part[] = [{ geo: new THREE.CircleGeometry(0.17, 6), color: 0xffffff, p: [0, 0.03, 0], r: [-Math.PI / 2 + 0.12, 0, 0], s: [1, 0.62, 1] }];
const pebble: Part[] = [{ geo: new THREE.IcosahedronGeometry(0.16, 0), color: 0xffffff, p: [0, 0.05, 0], s: [1.2, 0.6, 1] }];

const roundTree = (trunk: number, a: number, b: number, c: number): Part[] => [
  { geo: cyl(0.5, 0.8, 5, 9), color: trunk, p: [0, 2.5, 0] },
  { geo: new THREE.IcosahedronGeometry(3, 1), color: a, p: [0, 7, 0] },
  { geo: new THREE.IcosahedronGeometry(2.2, 1), color: b, p: [2, 6, 1] },
  { geo: new THREE.IcosahedronGeometry(2.1, 1), color: c, p: [-2, 6.2, 0.4] },
];

const roundBush = (a: number, b: number, c: number): Part[] => [
  { geo: new THREE.IcosahedronGeometry(1.6, 1), color: a, p: [0, 1.1, 0] },
  { geo: new THREE.IcosahedronGeometry(1.1, 1), color: b, p: [1.2, 0.8, 0.5] },
  { geo: new THREE.IcosahedronGeometry(1.2, 1), color: c, p: [-1.1, 0.7, 0.3] },
];

const snowPine = (k: number): Part[] => [
  { geo: cyl(0.35, 0.5, 1.4, 8), color: 0x6b452e, p: [0, 0.6, 0] },
  ...[[2.3, 2.6, 2.2], [1.8, 2.4, 3.8], [1.2, 2.1, 5.3]].flatMap(([r, h, y]): Part[] => [
    { geo: cone(r * k, h, 9), color: 0x2b6b55, p: [0, y, 0] },
    { geo: cone(r * k * 0.68, h * 0.68, 9), color: 0xf6fbff, p: [0, y + h * 0.19, 0] },
  ]),
];

const flecks = (g: CanvasRenderingContext2D, size: number, rand: Rand, light: string, dark: string, n = 15000) => {
  for (let i = 0; i < n; i++) {
    g.strokeStyle = rand() > 0.5 ? light : dark;
    const x = rand() * size;
    const y = rand() * size;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 6);
    g.stroke();
  }
};

const stripes = (g: CanvasRenderingContext2D, size: number, a: string, b: string) => {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.fillRect((i * size) / 4, 0, size / 4 + 1, size);
  }
};

const THEMES: Theme[] = [
  {
    lights: [
      { sky: 0xbfe6f2, sun: 0xfff0cf, sunPower: 3.1, ambient: 0xd8f0ff, ground: 0x5a8a45, ambientPower: 1.0, dir: [9, 17, 7] },
      { sky: 0xffdcae, sun: 0xffd08a, sunPower: 3.2, ambient: 0xffe9d0, ground: 0x6b7b3f, ambientPower: 1.0, dir: [-14, 11, 6] },
    ],
    field: 0x4d8c3c,
    texture: (g, s, r) => {
      stripes(g, s, "#5fa843", "#74bd50");
      flecks(g, s, r, "rgba(190,235,120,0.16)", "rgba(25,80,35,0.16)");
    },
    props: [
      { kind: "rock", n: 3, s: [1.2, 1.7] },
      { kind: "pot", n: 3, s: [1.1, 1.3] },
      { kind: "mushroom", n: 3, s: [1, 1.3] },
      { kind: "gnome", n: 2, s: [1.1, 1.2] },
    ],
    decor: [
      { parts: tuft(0x6fbf4c, 0x5aa53f), density: 1.25, tints: [0xffffff, 0xe8ffd0, 0xd6f0c0, 0xfff8c8] },
      { parts: flower, density: 0.1, tints: [0xffffff, 0xffd9ee, 0xe3dcff], patches: true },
    ],
    picket: [
      { geo: new THREE.BoxGeometry(0.52, 1.35, 0.12), color: 0xf5f3ea, p: [0, 0.67, 0] },
      { geo: new THREE.CylinderGeometry(0, 0.368, 0.35, 4, 1), color: 0xf5f3ea, p: [0, 1.52, 0], r: [0, Math.PI / 4, 0], s: [1, 1, 0.24] },
    ],
    pitch: 0.79,
    rail: 0xdedbcd,
    bush: roundBush(0x3c8a45, 0x4b9e4f, 0x327a40),
    tree: roundTree(0x7a5238, 0x3f9148, 0x52a854, 0x37813f),
    grip: 11,
  },
  {
    lights: [
      { sky: 0xc9ecff, sun: 0xffecc0, sunPower: 3.3, ambient: 0xe2f1ff, ground: 0x7a5a3c, ambientPower: 1.15, dir: [-9, 16, 8] },
      { sky: 0xffc48f, sun: 0xffb163, sunPower: 3.4, ambient: 0xffdcc4, ground: 0x7a5a3c, ambientPower: 1.15, dir: [-15, 10, 5] },
    ],
    field: 0x5f9a42,
    texture: (g, s, r) => {
      g.fillStyle = "#96653f";
      g.fillRect(0, 0, s, s);
      // Ploughed furrows
      for (let i = 0; i < 12; i++) {
        const y = (i * s) / 12;
        const grad = g.createLinearGradient(0, y, 0, y + s / 12);
        grad.addColorStop(0, "rgba(50,26,12,0.5)");
        grad.addColorStop(0.3, "rgba(50,26,12,0)");
        grad.addColorStop(0.55, "rgba(230,175,115,0.32)");
        grad.addColorStop(1, "rgba(50,26,12,0.1)");
        g.fillStyle = grad;
        g.fillRect(0, y, s, s / 12);
      }
      flecks(g, s, r, "rgba(225,175,120,0.2)", "rgba(45,22,10,0.24)", 9000);
    },
    props: [
      { kind: "carrot", n: 5, s: [1.1, 1.5] },
      { kind: "cabbage", n: 4, s: [1.1, 1.45] },
      { kind: "can", n: 2, s: [1.2, 1.35] },
      { kind: "scarecrow", n: 2, s: [1.2, 1.3] },
    ],
    decor: [
      { parts: sprout, density: 0.42, tints: [0xffffff, 0xe6ffd0, 0xd0f0b0], size: [0.9, 1.5] },
      { parts: tuft(0x7cc450, 0x5da63e), density: 0.22, tints: [0xffffff, 0xfff0b0] },
    ],
    picket: [
      { geo: new THREE.BoxGeometry(0.72, 1.5, 0.13), color: 0xa9713f, p: [0, 0.75, 0] },
      { geo: new THREE.BoxGeometry(0.06, 1.3, 0.15), color: 0x8a5930, p: [0.12, 0.72, 0] },
    ],
    pitch: 0.86,
    rail: 0x7d5029,
    bush: roundBush(0x4f9a3c, 0x6bb347, 0x3f8636),
    tree: [
      ...roundTree(0x7a5238, 0x4a9a40, 0x66b04a, 0x3f8838),
      ...[[1.2, 8.6, 2.2], [-2, 7.4, 2], [2.9, 6.6, 2.4], [0, 6, 2.9], [-3, 5.4, 1.8]].map((p): Part => ({ geo: smallSphere, color: 0xe8392f, p: [p[0], p[1], p[2]], s: [0.42, 0.42, 0.42] })),
    ],
    grip: 11,
  },
  {
    lights: [
      { sky: 0xffd3a0, sun: 0xffc27a, sunPower: 3.1, ambient: 0xffe6cc, ground: 0x7d6236, ambientPower: 1.05, dir: [-13, 12, 7] },
      { sky: 0x6a5a92, sun: 0xffa45e, sunPower: 2.7, ambient: 0xc3b0ec, ground: 0x5f4a3c, ambientPower: 1.25, dir: [14, 10, 5] },
    ],
    field: 0xa8893f,
    texture: (g, s, r) => {
      stripes(g, s, "#bd9a48", "#cdaa55");
      flecks(g, s, r, "rgba(255,225,140,0.22)", "rgba(110,70,20,0.18)");
    },
    props: [
      { kind: "pumpkin", n: 6, s: [1, 1.7] },
      { kind: "hay", n: 4, s: [1.15, 1.4] },
      { kind: "stump", n: 3, s: [1.1, 1.3] },
      { kind: "scarecrow", n: 1, s: [1.25, 1.25] },
    ],
    decor: [
      { parts: tuft(0xd8b552, 0xb98f35, 0.5), density: 0.6, tints: [0xffffff, 0xffe9b0, 0xe8c890] },
      { parts: leaf, density: 0.55, tints: [0xe0531f, 0xf08a24, 0xc23a22, 0xf4bb35], size: [0.9, 1.7] },
    ],
    picket: [
      { geo: new THREE.BoxGeometry(0.44, 1.5, 0.12), color: 0x6d4a35, p: [0, 0.75, 0] },
      { geo: new THREE.CylinderGeometry(0, 0.31, 0.5, 4, 1), color: 0x6d4a35, p: [0, 1.74, 0], r: [0, Math.PI / 4, 0], s: [1, 1, 0.27] },
    ],
    pitch: 0.82,
    rail: 0x553826,
    bush: roundBush(0xc9632a, 0xe08a30, 0xa8482a),
    tree: roundTree(0x5e3f2c, 0xe07a28, 0xf0a035, 0xc24f28),
    drift: { color: 0xf08a24, fall: 1.5, size: 0.2 },
    grip: 11,
  },
  {
    lights: [
      { sky: 0xffdbe4, sun: 0xffe2c4, sunPower: 2.5, ambient: 0xffeaf0, ground: 0xb5a582, ambientPower: 0.95, dir: [13, 13, -3] },
      { sky: 0x9fd8dc, sun: 0xfff2d8, sunPower: 2.6, ambient: 0xddf5f5, ground: 0xa89c7c, ambientPower: 0.95, dir: [8, 17, 8] },
    ],
    field: 0x7fa65a,
    texture: (g, s, r) => {
      g.fillStyle = "#dccba2";
      g.fillRect(0, 0, s, s);
      // Raked waves
      for (let i = 0; i < 40; i++) {
        const y0 = ((i + 0.5) * s) / 40;
        for (const [off, col] of [[0, "rgba(140,112,66,0.42)"], [4, "rgba(255,248,224,0.6)"]] as const) {
          g.strokeStyle = col;
          g.lineWidth = 4;
          g.beginPath();
          for (let x = 0; x <= s; x += 16) g.lineTo(x, y0 + off + Math.sin((x / s) * Math.PI * 4) * 11);
          g.stroke();
        }
      }
      g.lineWidth = 1;
      flecks(g, s, r, "rgba(255,250,230,0.25)", "rgba(130,105,60,0.2)", 7000);
    },
    props: [
      { kind: "lantern", n: 4, s: [1.2, 1.4] },
      { kind: "boulder", n: 5, s: [1.1, 1.9] },
      { kind: "bamboo", n: 4, s: [1.1, 1.3] },
      { kind: "bonsai", n: 3, s: [1.15, 1.35] },
    ],
    decor: [
      { parts: pebble, density: 0.3, tints: [0x8b929b, 0xb6b2a6, 0x6d7580], patches: true, size: [0.8, 1.9] },
      { parts: leaf, density: 0.3, tints: [0xf7a3bd, 0xffc9d8, 0xf58cae], size: [0.5, 0.9] },
    ],
    picket: [
      { geo: cyl(0.2, 0.2, 1.6, 9), color: 0xc9b060, p: [0, 0.8, 0] },
      { geo: cyl(0.22, 0.22, 0.07, 9), color: 0x97803c, p: [0, 0.6, 0] },
      { geo: cyl(0.22, 0.22, 0.07, 9), color: 0x97803c, p: [0, 1.25, 0] },
    ],
    pitch: 0.46,
    rail: 0x6b5328,
    bush: roundBush(0x4f8f4f, 0x67a85c, 0x3f7d4a),
    tree: roundTree(0x59402f, 0xf49ab6, 0xffbfd0, 0xe97fa3),
    drift: { color: 0xffb3c8, fall: 1.1, size: 0.15 },
    grip: 11,
  },
  {
    lights: [
      { sky: 0xb4d3ee, sun: 0xfff1dc, sunPower: 2.7, ambient: 0xcfe2fa, ground: 0x93a9c4, ambientPower: 0.85, dir: [11, 13, 6] },
      { sky: 0x33457f, sun: 0xb7c8ff, sunPower: 1.9, ambient: 0x8fa6e8, ground: 0x5a6fa0, ambientPower: 1.0, dir: [-8, 15, -5] },
    ],
    field: 0xdbe8f4,
    texture: (g, s, r) => {
      g.fillStyle = "#e4eef8";
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 46; i++) {
        const rad = 50 + r() * 110;
        const x = rad + r() * (s - rad * 2);
        const y = rad + r() * (s - rad * 2);
        const grad = g.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, i % 2 ? "rgba(168,200,232,0.4)" : "rgba(255,255,255,0.65)");
        grad.addColorStop(1, "rgba(228,238,248,0)");
        g.fillStyle = grad;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      flecks(g, s, r, "rgba(255,255,255,0.5)", "rgba(140,175,212,0.18)", 6000);
    },
    props: [
      { kind: "snowman", n: 3, s: [1.1, 1.3] },
      { kind: "pine", n: 5, s: [1, 1.35] },
      { kind: "ice", n: 5, s: [1.1, 1.6] },
      { kind: "gift", n: 3, s: [1, 1.2] },
    ],
    decor: [
      { parts: tuft(0xa6c9b8, 0x7fae9d, 0.36), density: 0.24, tints: [0xffffff, 0xd6ecff] },
      { parts: [{ geo: smallSphere, color: 0xffffff, p: [0, 0, 0], s: [0.5, 0.13, 0.4] }], density: 0.12, tints: [0xffffff, 0xeaf4ff], size: [0.8, 1.8] },
    ],
    picket: [
      { geo: new THREE.BoxGeometry(0.52, 1.35, 0.12), color: 0x6f94bd, p: [0, 0.67, 0] },
      { geo: box(0.58, 0.2, 0.26, 0.08), color: 0xffffff, p: [0, 1.4, 0] },
    ],
    pitch: 0.79,
    rail: 0x557aa5,
    bush: snowPine(0.62).map((p) => ({ ...p })),
    tree: snowPine(1.1),
    drift: { color: 0xffffff, fall: 2.6, size: 0.13 },
    grip: 3.6,
  },
];

/* --------------------------------------------------------------- world --- */

const TILE = 17;
const FENCE = 1.4;
const GROW_TIME = 2;
const DRIFT = 130;

export function burrowsFor(size: number): [number, number][] {
  const k = size - 3.4;
  return [[-k, -k], [0, -k], [k, -k], [k, 0], [k, k], [0, k], [-k, k], [-k, 0]];
}

interface Prop {
  x: number;
  z: number;
  r: number;
  s: number;
  mesh: THREE.Mesh;
  ring: number;
  /** <0 while waiting to pop up, 1 when settled */
  pop: number;
  on: boolean;
}

export class World {
  /** Half-width right now; grows smoothly at the start of a level. */
  arena = arenaSize(1);
  burrows: [number, number][] = [];
  colliders: Collider[] = [];
  grip = 11;
  garden = -1;
  level = 0;

  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x558844, 1);
  private sky = new THREE.Color();
  private fog = new THREE.Fog(0xffffff, 40, 88);
  private sunDir = new THREE.Vector3(9, 17, 7);
  private light = THEMES[0].lights[0];
  private theme = THEMES[0];
  private tmp = new THREE.Color();
  private tmpV = new THREE.Vector3();
  private o = new THREE.Object3D();

  private group = new THREE.Group();
  private lawn!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private texture!: THREE.CanvasTexture;
  private pickets!: THREE.InstancedMesh;
  private rails!: THREE.InstancedMesh;
  private hedges!: THREE.InstancedMesh;
  private trees!: THREE.InstancedMesh;
  private decor: { mesh: THREE.InstancedMesh; rings: number[] }[] = [];
  private props: Prop[] = [];
  private mounds: THREE.Mesh[] = [];
  private moundPop = 1;
  private drift: THREE.InstancedMesh | null = null;
  private driftAt: number[] = [];
  private surround: { side: number; t: number; d: number; rot: number; s: number }[] = [];
  private time = 0;

  private from = this.arena;
  private target = this.arena;
  private growT = 1;

  constructor(private scene: THREE.Scene, private lowPower: boolean) {
    scene.background = this.sky;
    scene.fog = this.fog;
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(lowPower ? 1024 : 2048);
    const c = s.shadow.camera;
    c.left = c.bottom = -25;
    c.right = c.top = 25;
    c.near = 1;
    c.far = 75;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.04;
    scene.add(s, s.target, this.hemi, this.group);

    const r = rng(5);
    for (let i = 0; i < 300; i++) this.surround.push({ side: i % 4, t: r() * 2 - 1, d: r(), rot: r() * 6.28, s: r() });
  }

  get growing() {
    return this.growT < 1;
  }

  /** Moves to a level. `snap` skips the growing animation (title screen, new run). */
  setLevel(level: number, snap = false) {
    this.level = level;
    const g = gardenIndex(level);
    const target = arenaSize(level);
    if (snap) this.arena = target;
    if (g !== this.garden) this.build(g);
    this.from = this.arena;
    this.target = target;
    this.growT = this.from === target ? 1 : 0;
    this.light = this.theme.lights[(level - 1) % LEVELS_PER_GARDEN];
    if (snap) this.applyLight(1);

    this.burrows = burrowsFor(target);
    this.burrows.forEach(([x, z], i) => this.mounds[i].position.set(x, 0, z));
    this.moundPop = snap ? 1 : -0.75;

    this.colliders = [];
    for (const p of this.props) {
      const on = p.ring + p.r + 2.3 < target;
      if (on && !p.on) p.pop = snap ? 1 : -0.4 - Math.random() * 0.5;
      p.on = on;
      p.mesh.visible = on;
      if (on) this.colliders.push({ x: p.x, z: p.z, r: p.r });
    }
    this.animatePops(0);
    this.layoutEdge();
  }

  private build(index: number) {
    this.clear();
    this.garden = index;
    const theme = (this.theme = THEMES[index % THEMES.length]);
    this.grip = theme.grip;
    const rand = rng(97 + index * 131);
    const first = gardenLevel(index);
    const maxSize = arenaSize(first + LEVELS_PER_GARDEN - 1);

    const cv = document.createElement("canvas");
    cv.width = cv.height = 1024;
    theme.texture(cv.getContext("2d")!, 1024, rand);
    this.texture = new THREE.CanvasTexture(cv);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.anisotropy = 8;
    this.lawn = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.95 }));
    this.lawn.rotation.x = -Math.PI / 2;
    this.lawn.receiveShadow = true;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), new THREE.MeshStandardMaterial({ color: theme.field, roughness: 1 }));
    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.05;
    field.receiveShadow = true;
    this.group.add(this.lawn, field);

    // Fence and surroundings are laid out by layoutEdge as the ground grows.
    const maxEdge = maxSize + FENCE;
    this.pickets = this.instances(theme.picket, Math.ceil((maxEdge * 2) / theme.pitch + 1) * 4, true);
    this.rails = this.instances([{ geo: new THREE.BoxGeometry(1, 1, 1), color: theme.rail }], 8, true);
    this.hedges = this.instances(theme.bush, 260, true);
    this.trees = this.instances(theme.tree, 40, false);
    const tint = [0xffffff, 0xeef8e6, 0xdfeee0];
    for (let i = 0; i < 260; i++) this.hedges.setColorAt(i, this.tmp.set(tint[i % 3]));

    // Burrows
    const clods: Part[] = [
      { geo: new THREE.TorusGeometry(1.05, 0.34, 7, 18), color: 0x7a4f33, r: [Math.PI / 2, 0, 0], s: [1, 1, 0.8] },
      { geo: new THREE.CircleGeometry(1.0, 18), color: 0x24150d, p: [0, 0.07, 0], r: [-Math.PI / 2, 0, 0] },
    ];
    for (let i = 0; i < 9; i++) {
      const a = rand() * 6.28;
      const d = 1.15 + rand() * 0.6;
      const k = 0.12 + rand() * 0.16;
      clods.push({ geo: new THREE.DodecahedronGeometry(k), color: i % 2 ? 0x8d5f3f : 0x64402a, p: [Math.cos(a) * d, k * 0.6, Math.sin(a) * d] });
    }
    const mound = bake(clods);
    for (let i = 0; i < 8; i++) {
      const m = mesh(mound);
      m.rotation.y = rand() * 6;
      this.mounds.push(m);
      this.group.add(m);
    }

    this.placeProps(theme, rand, first, maxSize);

    // Decor is sorted from the centre out, so growing just means drawing more of it.
    for (const d of theme.decor) {
      const n = Math.min(this.lowPower ? 1500 : 3800, Math.round((maxSize * 2 + 2) ** 2 * d.density * (this.lowPower ? 0.45 : 1)));
      const spots: { x: number; z: number; ring: number; k: number }[] = [];
      const centres = Array.from({ length: Math.ceil(maxSize * 0.8) }, () => [(rand() * 2 - 1) * maxSize, (rand() * 2 - 1) * maxSize]);
      for (let i = 0; i < n; i++) {
        const k = i % centres.length;
        const lim = maxSize + 1;
        const x = d.patches ? centres[k][0] + (rand() + rand() - 1) * 2.4 : (rand() * 2 - 1) * lim;
        const z = d.patches ? centres[k][1] + (rand() + rand() - 1) * 2.4 : (rand() * 2 - 1) * lim;
        spots.push({ x, z, ring: Math.max(Math.abs(x), Math.abs(z)), k });
      }
      spots.sort((a, b) => a.ring - b.ring);
      const im = this.instances(d.parts, n, false);
      const [lo, hi] = d.size ?? [0.7, 1.4];
      spots.forEach((p, i) => {
        this.o.position.set(p.x, 0, p.z);
        this.o.rotation.set(0, rand() * 6.28, 0);
        this.o.scale.setScalar(lo + rand() * (hi - lo));
        this.o.updateMatrix();
        im.setMatrixAt(i, this.o.matrix);
        im.setColorAt(i, this.tmp.set(d.tints[(d.patches ? p.k : Math.floor(rand() * 99)) % d.tints.length]));
      });
      this.decor.push({ mesh: im, rings: spots.map((p) => p.ring) });
    }

    if (theme.drift) {
      const m = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(theme.drift.size, theme.drift.size),
        new THREE.MeshBasicMaterial({ color: theme.drift.color, side: THREE.DoubleSide }),
        DRIFT,
      );
      m.frustumCulled = false;
      this.drift = m;
      this.driftAt = Array.from({ length: DRIFT * 3 }, () => Math.random());
      this.group.add(m);
    }
  }

  private placeProps(theme: Theme, rand: Rand, first: number, maxSize: number) {
    const holes = [...burrowsFor(arenaSize(first)), ...burrowsFor(maxSize)];
    const placed: Collider[] = [];
    // Keep cover roughly as dense as the ground gets bigger.
    const fill = (maxSize / 21) ** 1.5;
    const kinds = theme.props.flatMap((p) => Array.from({ length: Math.max(1, Math.round(p.n * fill)) }, () => p));
    for (const spec of kinds) {
      const s = spec.s[0] + rand() * (spec.s[1] - spec.s[0]);
      const r = PROP_RADIUS[spec.kind] * s;
      for (let tries = 0; tries < 60; tries++) {
        const lim = maxSize - r - 2.4;
        const x = (rand() * 2 - 1) * lim;
        const z = (rand() * 2 - 1) * lim;
        const clear =
          Math.hypot(x, z - 2) > r + 5 &&
          holes.every(([hx, hz]) => Math.hypot(x - hx, z - hz) > r + 3.8) &&
          placed.every((q) => Math.hypot(x - q.x, z - q.z) > r + q.r + 3);
        if (!clear) continue;
        placed.push({ x, z, r });
        const m = mesh(propGeometry(spec.kind, placed.length), spec.kind === "rock" || spec.kind === "boulder" ? matte : glossy);
        m.position.set(x, 0, z);
        // Things with faces look toward the camera.
        m.rotation.y = ["gnome", "scarecrow", "snowman", "pumpkin"].includes(spec.kind) ? (rand() - 0.5) * 1.2 : rand() * 6.28;
        this.group.add(m);
        this.props.push({ x, z, r, s, mesh: m, ring: Math.max(Math.abs(x), Math.abs(z)), pop: 1, on: false });
        break;
      }
    }
  }

  private instances(parts: Part[], n: number, cast: boolean) {
    const im = new THREE.InstancedMesh(bake(parts), matte, n);
    im.castShadow = cast;
    im.receiveShadow = true;
    im.frustumCulled = false;
    this.group.add(im);
    return im;
  }

  private clear() {
    this.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (o.material !== matte && o.material !== glossy) o.material.dispose();
      }
    });
    this.group.clear();
    this.texture?.dispose();
    this.decor = [];
    this.props = [];
    this.mounds = [];
    this.drift = null;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
  }

  /** Places everything that depends on where the fence currently is. */
  private layoutEdge() {
    const { o } = this;
    const edge = this.arena + FENCE;
    const size = edge * 2 + 0.2;
    this.lawn.scale.set(size, size, 1);
    const rep = size / TILE;
    this.texture.repeat.set(rep, rep);
    this.texture.offset.set(0.5 - rep / 2, 0.5 - rep / 2);

    const put = (im: THREE.InstancedMesh, i: number, side: number, along: number, out: number, y: number) => {
      if (side === 0) o.position.set(along, y, -out);
      else if (side === 1) o.position.set(along, y, out);
      else if (side === 2) o.position.set(-out, y, along);
      else o.position.set(out, y, along);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    };

    const per = Math.round(((this.target + FENCE) * 2) / this.theme.pitch);
    const stretch = edge / (this.target + FENCE);
    this.pickets.count = per * 4;
    for (let i = 0; i < per * 4; i++) {
      const side = Math.floor(i / per);
      o.rotation.set(0, side < 2 ? 0 : Math.PI / 2, 0);
      o.scale.set(stretch, 1, 1);
      put(this.pickets, i, side, (((i % per) + 0.5) / per) * edge * 2 - edge, edge, 0);
    }
    for (let i = 0; i < 8; i++) {
      const side = i % 4;
      o.rotation.set(0, side < 2 ? 0 : Math.PI / 2, 0);
      o.scale.set(edge * 2, 0.14, 0.1);
      put(this.rails, i, side, 0, edge + 0.12, i < 4 ? 0.45 : 1.05);
    }

    const hedges = Math.min(260, Math.round(edge * 6.4));
    this.hedges.count = hedges;
    for (let i = 0; i < hedges; i++) {
      const q = this.surround[i];
      o.rotation.set(0, q.rot, 0);
      // The near side stays low so it never blocks the view.
      o.scale.setScalar(q.side === 1 ? 0.7 + q.s * 0.3 : 0.9 + q.s * 0.8);
      put(this.hedges, i, q.side, q.t * (edge + 13), edge + 3.4 + q.d * 7, q.side === 1 ? -0.5 : 0);
    }
    const trees = Math.min(40, Math.round(edge * 0.85));
    this.trees.count = trees;
    for (let i = 0; i < trees; i++) {
      const q = this.surround[299 - i];
      const side = [0, 0, 2, 3][i % 4];
      o.rotation.set(0, q.rot, 0);
      o.scale.setScalar(1 + q.s * 0.4);
      put(this.trees, i, side, side === 0 ? q.t * (edge + 12) : q.t * edge * 0.7 - edge * 0.25, edge + 13 + q.d * 6, 0);
    }
    for (const im of [this.pickets, this.rails, this.hedges, this.trees]) im.instanceMatrix.needsUpdate = true;

    for (const d of this.decor) {
      let n = d.rings.findIndex((r) => r > this.arena + 1);
      if (n < 0) n = d.rings.length;
      d.mesh.count = n;
    }
  }

  private animatePops(dt: number) {
    const spring = (k: number) => (k <= 0 ? 0.001 : k >= 1 ? 1 : 1 - Math.cos(k * 7.5) * (1 - k) ** 2);
    if (dt === 0 || this.moundPop < 1) {
      this.moundPop = Math.min(1, this.moundPop + dt * 0.55);
      for (const m of this.mounds) m.scale.setScalar(spring(clamp01(this.moundPop * 2)));
    }
    for (const p of this.props) {
      if (!p.on || (p.pop >= 1 && dt > 0)) continue;
      p.pop = Math.min(1, p.pop + dt * 1.6);
      p.mesh.scale.setScalar(p.s * spring(p.pop));
    }
  }

  private applyLight(k: number) {
    const t = this.light;
    this.sky.lerp(this.tmp.set(t.sky), k);
    this.fog.color.copy(this.sky);
    this.sun.color.lerp(this.tmp.set(t.sun), k);
    this.sun.intensity += (t.sunPower - this.sun.intensity) * k;
    this.hemi.color.lerp(this.tmp.set(t.ambient), k);
    this.hemi.groundColor.lerp(this.tmp.set(t.ground), k);
    this.hemi.intensity += (t.ambientPower - this.hemi.intensity) * k;
    this.sunDir.lerp(this.tmpV.set(...t.dir), k);
  }

  /** Runs the growing animation, eases the light and keeps shadows centred. */
  update(dt: number, x: number, z: number) {
    this.time += dt;
    if (this.growT < 1) {
      this.growT = Math.min(1, this.growT + dt / GROW_TIME);
      const e = this.growT * this.growT * (3 - 2 * this.growT);
      this.arena = this.from + (this.target - this.from) * e;
      this.layoutEdge();
    }
    this.animatePops(dt);
    this.applyLight(1 - Math.exp(-dt * 1.4));
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).addScaledVector(this.sunDir, 1.6);

    const dr = this.theme.drift;
    if (this.drift && dr) {
      const a = this.driftAt;
      const wrap = (v: number, c: number, w: number) => c + ((((v - c) % w) + w * 1.5) % w) - w / 2;
      for (let i = 0; i < DRIFT; i++) {
        const y = 13 - ((a[i * 3 + 1] * 13 + this.time * dr.fall * (0.7 + a[i * 3] * 0.6)) % 13);
        const sway = Math.sin(this.time * 1.3 + i) * 0.8;
        this.o.position.set(wrap(a[i * 3] * 46 + this.time * 0.8 + sway, x, 46), y, wrap(a[i * 3 + 2] * 40, z, 40));
        this.o.rotation.set(this.time * 1.5 + i, i, this.time + i * 2);
        this.o.scale.setScalar(1);
        this.o.updateMatrix();
        this.drift.setMatrixAt(i, this.o.matrix);
      }
      this.drift.instanceMatrix.needsUpdate = true;
    }
  }

  get groundColor() {
    return GARDENS[this.garden % GARDENS.length].ground;
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
