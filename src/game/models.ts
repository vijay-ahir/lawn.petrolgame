import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { TankSpec } from "./config";
import type { EnemyKind, TankId } from "./types";

/**
 * Every model is baked into one vertex-coloured geometry per moving part, so a
 * full beetle costs three draw calls. All models face +Z.
 */
export type V3 = [number, number, number];

export interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  p?: V3;
  r?: V3;
  s?: V3;
}

export function bake(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const baked = parts.map(({ geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...p),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
        new THREE.Vector3(...s),
      ),
    );
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    c.set(color);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  });
  return mergeGeometries(baked)!;
}

/** A tapered rod between two points. */
export function rod(a: V3, b: V3, r1: number, r2: number, color: number): Part {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const geo = new THREE.CylinderGeometry(r2, r1, dir.length(), 7);
  const mid = from.add(to).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  return { geo, color, p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z] };
}

export const sphere = new THREE.SphereGeometry(1, 20, 14);
export const smallSphere = new THREE.SphereGeometry(1, 10, 8);
export const dome = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
export const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (a: number, b: number, h: number, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
export const cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);

export const glossy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 });
export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const wingMat = new THREE.MeshStandardMaterial({
  color: 0xe8f6ff,
  transparent: true,
  opacity: 0.55,
  roughness: 0.2,
  side: THREE.DoubleSide,
});

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material = matte, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/* --------------------------------------------------------------- tanks --- */

const TREAD = 0x23272f;
const STEEL = 0xd9dee6;
const BRASS = 0xffc62e;

/** Where the muzzle flash sits for each gun. */
const MUZZLE_Z: Record<TankId, number> = { windup: 2.1, twin: 2.0, boomer: 1.95, sprinkler: 1.8, longshot: 2.75 };

function barrelGeo(spec: TankSpec, count: number) {
  const parts: Part[] = [];
  const flat: V3 = [Math.PI / 2, 0, 0];
  const { accent, dark, light } = spec.colors;
  const gap = spec.id === "boomer" ? 0.46 : 0.3;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * gap;
    if (spec.id === "boomer") {
      parts.push(
        { geo: cyl(0.25, 0.3, 0.95), color: accent, p: [x, 0.04, 0.85], r: flat },
        { geo: cyl(0.34, 0.34, 0.24), color: STEEL, p: [x, 0.04, 1.32], r: flat },
        { geo: cyl(0.2, 0.2, 0.02), color: 0x101318, p: [x, 0.04, 1.45], r: flat },
      );
    } else if (spec.id === "sprinkler") {
      parts.push(
        { geo: cyl(0.09, 0.13, 0.8), color: BRASS, p: [x, 0, 0.8], r: flat },
        { geo: cyl(0.25, 0.1, 0.3), color: accent, p: [x, 0, 1.28], r: flat },
        { geo: cyl(0.21, 0.21, 0.03), color: 0xffffff, p: [x, 0, 1.44], r: flat },
      );
    } else if (spec.id === "longshot") {
      parts.push(
        { geo: box(0.09, 0.2, 1.9, 0.03), color: light, p: [x - 0.09, 0, 1.25] },
        { geo: box(0.09, 0.2, 1.9, 0.03), color: light, p: [x + 0.09, 0, 1.25] },
      );
      for (const z of [0.75, 1.25, 1.75, 2.15]) parts.push({ geo: new THREE.TorusGeometry(0.17, 0.045, 6, 16), color: accent, p: [x, 0, z] });
    } else {
      const thin = spec.id === "twin" ? 0.8 : 1;
      parts.push(
        { geo: cyl(0.12 * thin, 0.14 * thin, 1.25), color: STEEL, p: [x, 0, 0.95], r: flat },
        { geo: cyl(0.18 * thin, 0.18 * thin, 0.26), color: spec.id === "twin" ? dark : accent, p: [x, 0, 1.55], r: flat },
      );
    }
  }
  return bake(parts);
}

function turretParts(spec: TankSpec): Part[] {
  const { main, light, dark, accent } = spec.colors;
  const flag: Part[] = [
    rod([-0.35, 0.2, -0.35], [-0.42, 1.25, -0.45], 0.025, 0.015, TREAD),
    { geo: box(0.02, 0.24, 0.4, 0.01), color: spec.id === "boomer" ? 0xffd23f : 0xff5d73, p: [-0.42, 1.12, -0.66] },
  ];
  if (spec.id === "twin") {
    return [
      { geo: box(1.05, 0.42, 1.1, 0.16), color: light, p: [0, 0.12, -0.05] },
      { geo: box(0.85, 0.16, 0.7, 0.07), color: main, p: [0, 0.38, -0.12] },
      { geo: box(0.07, 0.44, 1.12, 0.02), color: accent, p: [0.3, 0.12, -0.05] },
      { geo: box(0.07, 0.44, 1.12, 0.02), color: accent, p: [-0.3, 0.12, -0.05] },
      ...flag,
    ];
  }
  if (spec.id === "boomer") {
    return [
      { geo: cyl(0.66, 0.8, 0.5, 8), color: light, p: [0, 0.1, 0] },
      { geo: cyl(0.5, 0.64, 0.16, 8), color: main, p: [0, 0.42, 0] },
      { geo: sphere, color: 0x1b1d26, p: [0.0, 0.6, -0.22], s: [0.24, 0.24, 0.24] },
      rod([0, 0.8, -0.22], [0.1, 0.98, -0.28], 0.035, 0.025, 0xffd23f),
      ...[-1, 1].map((s): Part => ({ geo: box(0.2, 0.3, 0.7, 0.06), color: accent, p: [s * 0.74, 0.08, -0.1] })),
      ...flag,
    ];
  }
  if (spec.id === "sprinkler") {
    return [
      { geo: cyl(0.6, 0.68, 0.26, 24), color: light, p: [0, 0, 0] },
      { geo: cyl(0.44, 0.44, 0.62, 20), color: 0xb8f2ff, p: [0, 0.4, -0.12] },
      { geo: cyl(0.48, 0.48, 0.09, 20), color: accent, p: [0, 0.72, -0.12] },
      { geo: cyl(0.48, 0.48, 0.09, 20), color: accent, p: [0, 0.16, -0.12] },
      { geo: smallSphere, color: dark, p: [0, 0.82, -0.12], s: [0.13, 0.13, 0.13] },
      rod([0.4, 0.55, 0], [0.42, 0.1, 0.5], 0.07, 0.07, dark),
      ...flag,
    ];
  }
  if (spec.id === "longshot") {
    return [
      { geo: box(0.86, 0.38, 1.35, 0.14), color: light, p: [0, 0.08, -0.12] },
      { geo: cyl(0.12, 0.12, 0.7, 14), color: dark, p: [0.24, 0.42, 0.05], r: [Math.PI / 2, 0, 0] },
      { geo: cyl(0.1, 0.1, 0.03, 14), color: accent, p: [0.24, 0.42, 0.42], r: [Math.PI / 2, 0, 0] },
      { geo: box(0.5, 0.1, 0.5, 0.04), color: accent, p: [-0.12, 0.3, -0.45] },
      ...flag,
    ];
  }
  return [
    { geo: cyl(0.56, 0.68, 0.36, 24), color: light, p: [0, 0.06, 0] },
    { geo: dome, color: light, p: [0, 0.23, 0], s: [0.56, 0.3, 0.56] },
    { geo: cyl(0.69, 0.69, 0.09, 24), color: 0xf4f7ff, p: [0, -0.06, 0] },
    { geo: cyl(0.22, 0.24, 0.12, 14), color: dark, p: [0.1, 0.52, -0.12] },
    ...flag,
  ];
}

export function buildTank(spec: TankSpec) {
  const root = new THREE.Group();
  const { main, light, dark } = spec.colors;
  const wide = spec.id === "boomer" ? 1.14 : spec.id === "twin" ? 0.94 : 1;

  const hull: Part[] = [
    { geo: box(1.15, 0.5, 1.95, 0.14), color: main, p: [0, 0.6, 0] },
    { geo: box(1.05, 0.3, 0.6, 0.1), color: light, p: [0, 0.8, 0.68], r: [0.32, 0, 0] },
    { geo: box(1.7, 0.1, 2.05, 0.05), color: dark, p: [0, 0.74, 0] },
    { geo: smallSphere, color: 0xfff3b0, p: [0.38, 0.72, 1.02], s: [0.13, 0.13, 0.09] },
    { geo: smallSphere, color: 0xfff3b0, p: [-0.38, 0.72, 1.02], s: [0.13, 0.13, 0.09] },
  ];
  if (spec.id === "boomer") hull.push({ geo: box(1.5, 0.26, 0.24, 0.06), color: 0x343a46, p: [0, 0.42, 1.12] });
  for (const side of [-1, 1]) {
    hull.push({ geo: box(0.42, 0.6, 2.2, 0.2), color: TREAD, p: [side * 0.74, 0.34, 0] });
    for (let i = 0; i < 4; i++) {
      hull.push({ geo: cyl(0.2, 0.2, 0.08, 14), color: BRASS, p: [side * 0.96, 0.32, -0.72 + i * 0.48], r: [0, 0, Math.PI / 2] });
    }
  }
  const body = mesh(bake(hull), glossy);

  const turret = new THREE.Group();
  turret.position.y = 0.98;
  const barrel = mesh(barrelGeo(spec, spec.barrels), glossy);
  barrel.position.y = 0.1;
  turret.add(mesh(bake(turretParts(spec)), glossy), barrel);

  // The wind-up key spins as the tank drives.
  const key = mesh(
    bake([
      { geo: cyl(0.07, 0.07, 0.5, 8), color: BRASS, p: [0, 0, -0.2], r: [Math.PI / 2, 0, 0] },
      { geo: new THREE.TorusGeometry(0.2, 0.07, 8, 16), color: BRASS, p: [0.22, 0, -0.48] },
      { geo: new THREE.TorusGeometry(0.2, 0.07, 8, 16), color: BRASS, p: [-0.22, 0, -0.48] },
    ]),
    glossy,
  );
  key.position.set(0, 0.66, -0.95);

  const chassis = new THREE.Group();
  chassis.scale.set(wide, 1, 1);
  chassis.add(body, key);
  root.add(chassis, turret);

  const setBarrels = (n: number) => {
    barrel.geometry.dispose();
    barrel.geometry = barrelGeo(spec, n);
  };
  const dispose = () => root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  return { root, chassis, turret, barrel, key, setBarrels, dispose, muzzleZ: MUZZLE_Z[spec.id] };
}

/* ------------------------------------------------------------- enemies --- */

interface Template {
  body: THREE.BufferGeometry;
  legsA?: THREE.BufferGeometry;
  legsB?: THREE.BufferGeometry;
  scale: number;
}

function eyes(y: number, z: number, spread: number, r: number): Part[] {
  const out: Part[] = [];
  for (const s of [-1, 1]) {
    out.push(
      { geo: smallSphere, color: 0xffffff, p: [s * spread, y, z], s: [r, r, r] },
      { geo: smallSphere, color: 0x14161c, p: [s * spread * 1.02, y + r * 0.12, z + r * 0.62], s: [r * 0.55, r * 0.55, r * 0.5] },
      // Angry brow
      { geo: box(r * 2.1, r * 0.5, r * 0.8, 0.02), color: 0x14161c, p: [s * spread, y + r * 0.85, z + r * 0.35], r: [0.2, 0, s * 0.45] },
    );
  }
  return out;
}

function legs(color: number, len = 1): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const make = (set: [number, number][]) => {
    const parts: Part[] = [];
    for (const [s, z] of set) {
      const knee: V3 = [s * 1.0 * len, 0.56, z * 1.25];
      parts.push(rod([s * 0.45, 0.35, z * 0.8], knee, 0.09, 0.075, color));
      parts.push(rod(knee, [s * 1.32 * len, 0, z * 1.55], 0.075, 0.03, color));
    }
    return bake(parts);
  };
  return [
    make([[-1, 0.5], [1, 0], [-1, -0.5]]),
    make([[1, 0.5], [-1, 0], [1, -0.5]]),
  ];
}

function shell(color: number, dark: number): Part[] {
  return [
    { geo: dome, color, p: [0, 0.32, -0.12], s: [0.78, 0.68, 0.95] },
    { geo: sphere, color: dark, p: [0, 0.34, -0.1], s: [0.74, 0.16, 0.9] },
    { geo: new THREE.TorusGeometry(0.82, 0.03, 6, 20, Math.PI), color: dark, p: [0, 0.32, -0.12], r: [0, Math.PI / 2, 0], s: [1.15, 0.84, 1] },
  ];
}

function buildTemplates(): Record<EnemyKind, Template> {
  const INK = 0x1b1d26;

  const [sA, sB] = legs(INK);
  const spots: Part[] = [];
  for (const s of [-1, 1]) {
    for (const [x, y, z, r] of [[0.38, 0.86, 0.18, 0.15], [0.56, 0.68, -0.28, 0.17], [0.3, 0.86, -0.56, 0.14]] as const) {
      spots.push({ geo: smallSphere, color: INK, p: [s * x, y, z], s: [r, r * 0.55, r], r: [0, 0, -s * 0.6] });
    }
  }
  const scuttler: Template = {
    body: bake([
      ...shell(0xf03a2b, INK),
      ...spots,
      { geo: sphere, color: INK, p: [0, 0.44, 0.76], s: [0.44, 0.34, 0.34] },
      ...eyes(0.6, 0.98, 0.2, 0.14),
      rod([0.14, 0.7, 0.9], [0.36, 1.08, 1.2], 0.03, 0.02, INK),
      rod([-0.14, 0.7, 0.9], [-0.36, 1.08, 1.2], 0.03, 0.02, INK),
    ]),
    legsA: sA,
    legsB: sB,
    scale: 0.92,
  };

  const [pA, pB] = legs(0x3a1a78);
  const spitter: Template = {
    body: bake([
      ...shell(0x8a45f5, 0x3a1a78),
      { geo: smallSphere, color: 0xff7ad0, p: [0.38, 0.92, -0.3], s: [0.24, 0.24, 0.24] },
      { geo: smallSphere, color: 0xff7ad0, p: [-0.38, 0.92, -0.3], s: [0.24, 0.24, 0.24] },
      { geo: smallSphere, color: 0xff7ad0, p: [0, 1.0, -0.64], s: [0.2, 0.2, 0.2] },
      { geo: sphere, color: 0x5b2bb5, p: [0, 0.5, 0.78], s: [0.42, 0.38, 0.36] },
      { geo: cyl(0.2, 0.12, 0.5, 12), color: 0xff7ad0, p: [0, 0.5, 1.25], r: [Math.PI / 2, 0, 0] },
      { geo: cyl(0.13, 0.13, 0.04, 12), color: INK, p: [0, 0.5, 1.5], r: [Math.PI / 2, 0, 0] },
      ...eyes(0.8, 0.98, 0.24, 0.14),
    ]),
    legsA: pA,
    legsB: pB,
    scale: 1.05,
  };

  const Y = 0xffc21a;
  const wasp: Template = {
    body: bake([
      { geo: sphere, color: Y, p: [0, 0.1, -0.35], s: [0.36, 0.36, 0.32] },
      { geo: sphere, color: INK, p: [0, 0.05, -0.62], s: [0.34, 0.34, 0.26] },
      { geo: sphere, color: Y, p: [0, 0, -0.85], s: [0.28, 0.28, 0.24] },
      { geo: sphere, color: INK, p: [0, -0.06, -1.04], s: [0.2, 0.2, 0.18] },
      { geo: cone(0.07, 0.4), color: 0xffffff, p: [0, -0.12, -1.35], r: [-Math.PI / 2, 0, 0] },
      { geo: sphere, color: INK, p: [0, 0.18, 0.1], s: [0.33, 0.33, 0.36] },
      { geo: sphere, color: Y, p: [0, 0.2, 0.52], s: [0.32, 0.3, 0.26] },
      ...eyes(0.3, 0.7, 0.2, 0.14),
      rod([0.2, 0, 0.1], [0.4, -0.45, -0.1], 0.03, 0.02, INK),
      rod([-0.2, 0, 0.1], [-0.4, -0.45, -0.1], 0.03, 0.02, INK),
    ]),
    scale: 1.05,
  };

  const [gA, gB] = legs(0x5a2a12, 1.05);
  const horn = (s: number): Part[] => [
    rod([s * 0.2, 0.5, 1.0], [s * 0.62, 0.6, 1.4], 0.12, 0.11, 0xffa53a),
    rod([s * 0.62, 0.6, 1.4], [s * 0.5, 0.66, 1.9], 0.11, 0.05, 0xffa53a),
    rod([s * 0.62, 0.6, 1.42], [s * 0.3, 0.62, 1.55], 0.07, 0.03, 0xffa53a),
  ];
  const stag: Template = {
    body: bake([
      ...shell(0x2c3350, 0xff8a1f),
      { geo: box(0.2, 0.1, 0.9, 0.04), color: 0xff8a1f, p: [0.4, 0.86, -0.15], r: [0, 0, -0.6] },
      { geo: box(0.2, 0.1, 0.9, 0.04), color: 0xff8a1f, p: [-0.4, 0.86, -0.15], r: [0, 0, 0.6] },
      { geo: box(1.0, 0.5, 0.5, 0.16), color: 0x222842, p: [0, 0.52, 0.76] },
      ...eyes(0.74, 0.98, 0.3, 0.13),
      ...horn(1),
      ...horn(-1),
    ]),
    legsA: gA,
    legsB: gB,
    scale: 1.55,
  };

  const [qA, qB] = legs(0x5e0f3c, 1.1);
  const crown: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    crown.push({ geo: cone(0.09, 0.34, 6), color: BRASS, p: [Math.sin(a) * 0.27, 1.04, 0.72 + Math.cos(a) * 0.27] });
  }
  const spikes: Part[] = [];
  for (const s of [-1, 1]) {
    for (const [x, y, z] of [[0.45, 0.85, 0.1], [0.62, 0.68, -0.35], [0.36, 0.84, -0.65]] as const) {
      spikes.push({ geo: cone(0.1, 0.42, 6), color: BRASS, p: [s * x, y, z], r: [0, 0, -s * 0.7] });
    }
  }
  const queen: Template = {
    body: bake([
      ...shell(0xd81b60, 0x5e0f3c),
      ...spikes,
      { geo: sphere, color: 0x8f1546, p: [0, 0.55, 0.76], s: [0.48, 0.42, 0.38] },
      { geo: cyl(0.3, 0.28, 0.12, 14), color: BRASS, p: [0, 0.9, 0.72] },
      ...crown,
      ...eyes(0.66, 1.02, 0.24, 0.16),
      rod([0.18, 0.36, 1.0], [0.08, 0.26, 1.35], 0.08, 0.03, BRASS),
      rod([-0.18, 0.36, 1.0], [-0.08, 0.26, 1.35], 0.08, 0.03, BRASS),
    ]),
    legsA: qA,
    legsB: qB,
    scale: 2.7,
  };

  const [fA, fB] = legs(INK);
  const fizzer: Template = {
    body: bake([
      { geo: sphere, color: 0xff6a1a, p: [0, 0.78, -0.1], s: [0.78, 0.74, 0.78] },
      { geo: new THREE.TorusGeometry(0.72, 0.09, 8, 26), color: 0xffe14a, p: [0, 0.78, -0.1], r: [0, Math.PI / 2, 0], s: [1, 1.01, 1] },
      { geo: new THREE.TorusGeometry(0.76, 0.07, 8, 26), color: INK, p: [0, 0.78, -0.1], r: [Math.PI / 2, 0, 0] },
      { geo: cyl(0.2, 0.24, 0.2, 12), color: INK, p: [0, 1.52, -0.1] },
      rod([0, 1.6, -0.1], [0.14, 1.95, -0.2], 0.05, 0.04, 0xf4ead0),
      { geo: new THREE.OctahedronGeometry(0.17), color: 0xffffff, p: [0.16, 2.02, -0.21] },
      { geo: new THREE.OctahedronGeometry(0.25), color: 0xffe14a, p: [0.16, 2.02, -0.22], r: [0.6, 0.6, 0] },
      ...eyes(0.98, 0.58, 0.25, 0.17),
    ]),
    legsA: fA, legsB: fB, scale: 0.92,
  };

  const G = 0x59d13a;
  const GD = 0x2c7a24;
  const hopLegs: Part[] = [];
  for (const s of [-1, 1]) {
    hopLegs.push(
      rod([s * 0.3, 0.5, -0.2], [s * 0.72, 1.35, -0.75], 0.17, 0.09, G),
      rod([s * 0.72, 1.35, -0.75], [s * 0.74, 0.04, -1.15], 0.08, 0.05, GD),
      rod([s * 0.74, 0.04, -1.15], [s * 0.78, 0.03, -0.8], 0.06, 0.04, GD),
      rod([s * 0.28, 0.45, 0.4], [s * 0.72, 0.02, 0.75], 0.07, 0.04, GD),
      rod([s * 0.28, 0.45, 0.1], [s * 0.78, 0.02, 0.15], 0.07, 0.04, GD),
      rod([s * 0.12, 1.02, 0.95], [s * 0.4, 1.65, 0.5], 0.03, 0.015, GD),
    );
  }
  const hopper: Template = {
    body: bake([
      { geo: sphere, color: G, p: [0, 0.6, -0.45], s: [0.36, 0.36, 0.95] },
      { geo: sphere, color: 0xb6f06a, p: [0, 0.44, -0.4], s: [0.3, 0.26, 0.85] },
      { geo: sphere, color: GD, p: [0, 0.74, 0.2], s: [0.4, 0.38, 0.45] },
      { geo: sphere, color: G, p: [0, 0.8, 0.8], s: [0.34, 0.4, 0.34] },
      ...eyes(0.98, 0.98, 0.25, 0.17),
      ...hopLegs,
    ]),
    scale: 1.15,
  };

  const T = 0x35c2b0;
  const snail: Template = {
    body: bake([
      { geo: sphere, color: 0xe9d8a6, p: [0, 0.22, 0.05], s: [0.52, 0.26, 1.45] },
      { geo: sphere, color: 0xe9d8a6, p: [0, 0.6, 1.05], s: [0.36, 0.58, 0.36] },
      // Shell with rolled rims
      { geo: sphere, color: T, p: [0, 0.98, -0.3], s: [0.66, 0.86, 0.9] },
      { geo: new THREE.TorusGeometry(0.55, 0.12, 8, 24), color: 0x8a5a34, p: [0.5, 0.98, -0.3], r: [0, Math.PI / 2, 0] },
      { geo: new THREE.TorusGeometry(0.55, 0.12, 8, 24), color: 0x8a5a34, p: [-0.5, 0.98, -0.3], r: [0, Math.PI / 2, 0] },
      { geo: new THREE.TorusGeometry(0.24, 0.1, 8, 20), color: 0x8a5a34, p: [0.66, 0.98, -0.3], r: [0, Math.PI / 2, 0] },
      { geo: new THREE.TorusGeometry(0.24, 0.1, 8, 20), color: 0x8a5a34, p: [-0.66, 0.98, -0.3], r: [0, Math.PI / 2, 0] },
      // Mortar
      { geo: cyl(0.36, 0.4, 0.2, 16), color: INK, p: [0, 1.74, -0.25] },
      rod([0, 1.7, -0.3], [0, 2.4, 0.35], 0.25, 0.22, 0x4a5266),
      rod([0, 2.28, 0.24], [0, 2.5, 0.44], 0.31, 0.31, STEEL),
      rod([0.16, 1.0, 1.15], [0.28, 1.5, 1.3], 0.07, 0.05, 0xe9d8a6),
      rod([-0.16, 1.0, 1.15], [-0.28, 1.5, 1.3], 0.07, 0.05, 0xe9d8a6),
      ...eyes(1.55, 1.32, 0.28, 0.16),
    ]),
    scale: 1.2,
  };

  const spiderLegs = (sets: [number, number][]) => {
    const parts: Part[] = [];
    for (const [s, z] of sets) {
      const knee: V3 = [s * 1.05, 1.15, z * 1.1];
      parts.push(rod([s * 0.3, 0.6, z * 0.4], knee, 0.09, 0.07, 0x3b4bd8), rod(knee, [s * 1.6, 0, z * 1.7], 0.07, 0.025, 0x1a2260));
    }
    return bake(parts);
  };
  const weaver: Template = {
    body: bake([
      { geo: sphere, color: 0x3b4bd8, p: [0, 0.88, -0.65], s: [0.66, 0.6, 0.78] },
      { geo: box(0.16, 0.06, 0.8, 0.02), color: 0xffffff, p: [0, 1.47, -0.65] },
      { geo: box(0.6, 0.06, 0.16, 0.02), color: 0xffffff, p: [0, 1.45, -0.55] },
      { geo: sphere, color: 0x1a2260, p: [0, 0.66, 0.25], s: [0.44, 0.38, 0.46] },
      ...eyes(0.84, 0.6, 0.18, 0.15),
      { geo: smallSphere, color: 0xff5d73, p: [0.38, 0.92, 0.44], s: [0.08, 0.08, 0.08] },
      { geo: smallSphere, color: 0xff5d73, p: [-0.38, 0.92, 0.44], s: [0.08, 0.08, 0.08] },
      { geo: cone(0.06, 0.26, 6), color: 0xffffff, p: [0.13, 0.42, 0.68], r: [Math.PI, 0, 0] },
      { geo: cone(0.06, 0.26, 6), color: 0xffffff, p: [-0.13, 0.42, 0.68], r: [Math.PI, 0, 0] },
    ]),
    legsA: spiderLegs([[-1, 0.8], [1, 0.25], [-1, -0.3], [1, -0.85]]),
    legsB: spiderLegs([[1, 0.8], [-1, 0.25], [1, -0.3], [-1, -0.85]]),
    scale: 1.05,
  };

  const FUR = 0x7a5138;
  const PINK = 0xff9fb0;
  const claws: Part[] = [];
  for (const s of [-1, 1]) {
    claws.push(
      rod([s * 0.6, 0.8, 0.2], [s * 1.0, 0.55, 0.7], 0.22, 0.2, FUR),
      { geo: sphere, color: PINK, p: [s * 1.05, 0.5, 0.82], s: [0.32, 0.16, 0.34] },
    );
    for (const k of [-0.2, 0, 0.2]) claws.push(rod([s * 1.05 + k, 0.5, 1.05], [s * 1.05 + k * 1.3, 0.34, 1.45], 0.08, 0.02, 0xfff6e0));
  }
  const mole: Template = {
    body: bake([
      { geo: sphere, color: FUR, p: [0, 0.75, -0.1], s: [0.85, 1.0, 0.82] },
      { geo: sphere, color: 0xa87a58, p: [0, 0.6, 0.22], s: [0.62, 0.72, 0.6] },
      { geo: cone(0.36, 0.75, 14), color: 0x8d6146, p: [0, 1.22, 0.85], r: [Math.PI / 2, 0, 0] },
      { geo: smallSphere, color: PINK, p: [0, 1.22, 1.24], s: [0.17, 0.15, 0.15] },
      { geo: box(0.2, 0.2, 0.06, 0.02), color: 0xffffff, p: [0, 0.96, 0.72] },
      ...eyes(1.42, 0.62, 0.3, 0.13),
      // Miner's helmet
      { geo: dome, color: BRASS, p: [0, 1.56, -0.06], s: [0.66, 0.5, 0.66] },
      { geo: cyl(0.76, 0.76, 0.07, 22), color: 0xe0a51c, p: [0, 1.56, 0] },
      { geo: cyl(0.17, 0.17, 0.16, 14), color: STEEL, p: [0, 1.8, 0.56], r: [Math.PI / 2, 0, 0] },
      { geo: cyl(0.13, 0.13, 0.03, 14), color: 0xfffbd0, p: [0, 1.8, 0.65], r: [Math.PI / 2, 0, 0] },
      ...claws,
    ]),
    scale: 2.2,
  };

  return { scuttler, spitter, wasp, stag, queen, fizzer, hopper, snail, weaver, mole };
}

let templates: Record<EnemyKind, Template> | null = null;
const wingGeo = (() => {
  const g = new THREE.SphereGeometry(1, 12, 6);
  g.scale(0.62, 0.02, 0.24);
  g.translate(0.62, 0, 0);
  return g;
})();

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Mesh;
  legsA?: THREE.Mesh;
  legsB?: THREE.Mesh;
  wings?: [THREE.Mesh, THREE.Mesh];
  scale: number;
}

export function buildEnemy(kind: EnemyKind): EnemyModel {
  templates ??= buildTemplates();
  const t = templates[kind];
  const root = new THREE.Group();
  root.scale.setScalar(t.scale);
  const body = mesh(t.body, glossy);
  root.add(body);
  const model: EnemyModel = { root, body, scale: t.scale };
  if (t.legsA && t.legsB) {
    model.legsA = mesh(t.legsA, glossy);
    model.legsB = mesh(t.legsB, glossy);
    root.add(model.legsA, model.legsB);
  }
  if (kind === "wasp") {
    const l = mesh(wingGeo, wingMat, false);
    const r = mesh(wingGeo, wingMat, false);
    l.position.set(0.1, 0.45, 0);
    r.position.set(-0.1, 0.45, 0);
    root.add(l, r);
    model.wings = [l, r];
  }
  return model;
}

export function setFlash(m: EnemyModel, on: boolean) {
  const mat = on ? flashMat : glossy;
  if (m.body.material !== mat) m.body.material = mat;
}

/* ------------------------------------------------------------- pickups --- */

let repairGeo: THREE.BufferGeometry | null = null;
let starGeo: THREE.BufferGeometry | null = null;

export function buildPickup(kind: "repair" | "scatter") {
  repairGeo ??= bake([
    { geo: box(0.85, 0.7, 0.85, 0.14), color: 0xffffff },
    { geo: box(0.52, 0.74, 0.17, 0.02), color: 0xe92f45 },
    { geo: box(0.17, 0.74, 0.52, 0.02), color: 0xe92f45 },
    { geo: box(0.52, 0.17, 0.89, 0.02), color: 0xe92f45 },
    { geo: box(0.17, 0.52, 0.89, 0.02), color: 0xe92f45 },
  ]);
  starGeo ??= bake([
    { geo: new THREE.OctahedronGeometry(0.5), color: 0xffd23f, s: [0.75, 1.2, 0.75] },
    { geo: new THREE.TorusGeometry(0.62, 0.07, 8, 24), color: 0xffffff, r: [Math.PI / 2, 0, 0] },
  ]);
  return mesh(kind === "repair" ? repairGeo : starGeo, glossy);
}
