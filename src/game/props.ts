import * as THREE from "three";
import { bake, box, cone, cyl, dome, rod, smallSphere, sphere, type Part } from "./models";

export type PropKind =
  | "rock" | "pot" | "mushroom" | "gnome"
  | "carrot" | "cabbage" | "can" | "scarecrow"
  | "pumpkin" | "hay" | "stump"
  | "lantern" | "bamboo" | "bonsai" | "boulder"
  | "snowman" | "pine" | "ice" | "gift";

const BRASS = 0xffc62e;
const INK = 0x14161c;

/** Collision radius at scale 1. */
export const PROP_RADIUS: Record<PropKind, number> = {
  rock: 1.08, pot: 1.08, mushroom: 0.78, gnome: 0.83,
  carrot: 0.72, cabbage: 1.12, can: 1.0, scarecrow: 0.6,
  pumpkin: 1.12, hay: 1.15, stump: 1.0,
  lantern: 0.75, bamboo: 0.85, bonsai: 1.0, boulder: 1.08,
  snowman: 0.95, pine: 0.95, ice: 0.9, gift: 0.95,
};

const ring = (n: number, off = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + off;
    return [Math.sin(a), Math.cos(a), a, i] as const;
  });

function stone(seed: number, a: number, b: number): Part[] {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 4.1 + seed) * Math.cos(v.z * 3.7 + seed * 2) * 0.12 + 1;
    pos.setXYZ(i, v.x * n, v.y * n * 0.78, v.z * n);
  }
  g.computeVertexNormals();
  return [
    { geo: g, color: a, p: [0, 0.4, 0] },
    { geo: g, color: b, p: [0.85, 0.12, 0.5], s: [0.42, 0.42, 0.42], r: [0, 1, 0] },
  ];
}

const BUILD: Record<PropKind, (seed: number) => Part[]> = {
  rock: (seed) => stone(seed, 0x9aa3ab, 0x838d96),
  boulder: (seed) => stone(seed, 0x6b7480, 0x59616c),

  pot: (seed) => [
    { geo: cyl(0.95, 0.66, 1.25, 22), color: 0xcf6a3e, p: [0, 0.62, 0] },
    { geo: cyl(1.08, 1.08, 0.3, 22), color: 0xe07c4d, p: [0, 1.28, 0] },
    { geo: cyl(0.92, 0.92, 0.04, 22), color: 0x4a2f22, p: [0, 1.44, 0] },
    ...ring(9).map(([s, c, a, i]): Part => ({ geo: smallSphere, color: i % 2 ? 0x2f8f4a : 0x45ad5b, p: [s * 0.5, 1.75 + (i % 3) * 0.16, c * 0.5], s: [0.24, 0.52, 0.12], r: [c * 0.7, a, 0] })),
    ...ring(5, seed).flatMap(([s, c]): Part[] => [
      { geo: smallSphere, color: 0xff5d73, p: [s * 0.4, 2.3, c * 0.4], s: [0.26, 0.2, 0.26] },
      { geo: smallSphere, color: 0xffd23f, p: [s * 0.42, 2.45, c * 0.42], s: [0.1, 0.08, 0.1] },
    ]),
  ],

  mushroom: (seed) => [
    { geo: cyl(0.36, 0.5, 1.2, 16), color: 0xf7f0dc, p: [0, 0.6, 0] },
    { geo: dome, color: 0xff9f2e, p: [0, 1.08, 0], s: [1.15, 0.85, 1.15] },
    { geo: cyl(1.13, 0.5, 0.12, 24), color: 0xf0e2bd, p: [0, 1.04, 0] },
    { geo: smallSphere, color: 0xffffff, p: [0, 1.92, 0], s: [0.24, 0.08, 0.24] },
    ...ring(7, seed).map(([s, c]): Part => ({ geo: smallSphere, color: 0xffffff, p: [s * 0.86, 1.6, c * 0.86], s: [0.18, 0.13, 0.18], r: [c * 0.7, 0, -s * 0.7] })),
    { geo: cyl(0.14, 0.18, 0.5, 10), color: 0xf7f0dc, p: [1.0, 0.25, 0.4] },
    { geo: dome, color: 0xff9f2e, p: [1.0, 0.46, 0.4], s: [0.42, 0.34, 0.42] },
  ],

  gnome: () => [
    { geo: cyl(0.5, 0.72, 1.1, 18), color: 0x2a9d8f, p: [0, 0.75, 0] },
    { geo: cyl(0.64, 0.64, 0.16, 18), color: 0x4a2f22, p: [0, 0.7, 0] },
    { geo: box(0.26, 0.2, 0.08, 0.03), color: BRASS, p: [0, 0.7, 0.62] },
    { geo: smallSphere, color: 0x4a2f22, p: [0.32, 0.14, 0.34], s: [0.26, 0.18, 0.42] },
    { geo: smallSphere, color: 0x4a2f22, p: [-0.32, 0.14, 0.34], s: [0.26, 0.18, 0.42] },
    { geo: sphere, color: 0xf6c9a4, p: [0, 1.6, 0.05], s: [0.46, 0.44, 0.44] },
    { geo: sphere, color: 0xffffff, p: [0, 1.32, 0.28], s: [0.42, 0.48, 0.28] },
    { geo: smallSphere, color: 0xeb9b78, p: [0, 1.62, 0.52], s: [0.13, 0.12, 0.13] },
    { geo: smallSphere, color: INK, p: [0.17, 1.72, 0.44], s: [0.05, 0.06, 0.04] },
    { geo: smallSphere, color: INK, p: [-0.17, 1.72, 0.44], s: [0.05, 0.06, 0.04] },
    { geo: cone(0.52, 1.25, 18), color: 0xe92f45, p: [0, 2.42, -0.06], r: [-0.12, 0, 0] },
    rod([0.5, 1.1, 0.05], [0.82, 0.8, 0.3], 0.15, 0.12, 0x2a9d8f),
    rod([-0.5, 1.1, 0.05], [-0.82, 0.8, 0.3], 0.15, 0.12, 0x2a9d8f),
  ],

  // Half-buried, shoulders out of the soil
  carrot: () => [
    { geo: cyl(0.66, 0.5, 1.3, 16), color: 0xff7f2a, p: [0, 0.6, 0] },
    { geo: dome, color: 0xff7f2a, p: [0, 1.24, 0], s: [0.66, 0.3, 0.66] },
    { geo: new THREE.TorusGeometry(0.61, 0.035, 6, 20), color: 0xd9601a, p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0] },
    { geo: new THREE.TorusGeometry(0.56, 0.035, 6, 20), color: 0xd9601a, p: [0, 0.4, 0], r: [Math.PI / 2, 0, 0] },
    { geo: new THREE.TorusGeometry(0.72, 0.24, 7, 18), color: 0x5e3a24, p: [0, 0.04, 0], r: [Math.PI / 2, 0, 0] },
    ...ring(7).flatMap(([s, c, , i]): Part[] => [
      rod([s * 0.12, 1.45, c * 0.12], [s * 0.6, 2.5 + (i % 2) * 0.35, c * 0.6], 0.07, 0.03, 0x3f9a3c),
      { geo: smallSphere, color: i % 2 ? 0x4fb548 : 0x3f9a3c, p: [s * 0.58, 2.4 + (i % 2) * 0.35, c * 0.58], s: [0.2, 0.42, 0.2], r: [c * 0.45, 0, -s * 0.45] },
    ]),
  ],

  cabbage: () => [
    { geo: sphere, color: 0xb9e27a, p: [0, 0.72, 0], s: [0.78, 0.72, 0.78] },
    ...ring(6).map(([s, c, a]): Part => ({ geo: sphere, color: 0x8fcf5a, p: [s * 0.5, 0.62, c * 0.5], s: [0.55, 0.62, 0.14], r: [0.35, a, 0] })),
    ...ring(7, 0.4).map(([s, c, a]): Part => ({ geo: sphere, color: 0x5aa845, p: [s * 0.85, 0.36, c * 0.85], s: [0.6, 0.52, 0.12], r: [0.85, a, 0] })),
  ],

  can: () => [
    { geo: cyl(0.72, 0.8, 1.35, 22), color: 0x3f9fd8, p: [0, 0.68, 0] },
    { geo: cyl(0.8, 0.8, 0.12, 22), color: 0x2a78ad, p: [0, 1.32, 0] },
    { geo: cyl(0.66, 0.66, 0.03, 22), color: 0x123a55, p: [0, 1.39, 0] },
    { geo: cyl(0.82, 0.82, 0.12, 22), color: 0x2a78ad, p: [0, 0.1, 0] },
    rod([0.6, 0.45, 0], [1.6, 1.5, 0], 0.17, 0.11, 0x3f9fd8),
    rod([1.52, 1.42, 0], [1.76, 1.66, 0], 0.13, 0.32, BRASS),
    { geo: new THREE.TorusGeometry(0.5, 0.08, 8, 20), color: 0x2a78ad, p: [-0.72, 0.85, 0] },
  ],

  scarecrow: () => [
    rod([0, 0, 0], [0, 2.6, 0], 0.1, 0.09, 0x7a5238),
    rod([-1.1, 1.75, 0], [1.1, 1.75, 0], 0.08, 0.08, 0x7a5238),
    { geo: cyl(0.4, 0.55, 1.05, 12), color: 0xd4483b, p: [0, 1.4, 0] },
    { geo: box(0.56, 0.34, 0.36, 0.1), color: 0xd4483b, p: [0.6, 1.75, 0] },
    { geo: box(0.56, 0.34, 0.36, 0.1), color: 0xd4483b, p: [-0.6, 1.75, 0] },
    { geo: cone(0.22, 0.4, 7), color: 0xf0cf62, p: [1.02, 1.75, 0], r: [0, 0, Math.PI / 2] },
    { geo: cone(0.22, 0.4, 7), color: 0xf0cf62, p: [-1.02, 1.75, 0], r: [0, 0, -Math.PI / 2] },
    { geo: sphere, color: 0xf2dca4, p: [0, 2.3, 0.02], s: [0.42, 0.42, 0.4] },
    { geo: smallSphere, color: INK, p: [0.15, 2.38, 0.38], s: [0.07, 0.08, 0.04] },
    { geo: smallSphere, color: INK, p: [-0.15, 2.38, 0.38], s: [0.07, 0.08, 0.04] },
    { geo: cone(0.07, 0.24, 6), color: 0xff7f2a, p: [0, 2.26, 0.5], r: [Math.PI / 2, 0, 0] },
    { geo: cyl(0.75, 0.78, 0.07, 18), color: 0xcf9f3c, p: [0, 2.6, 0], r: [0.08, 0, 0.08] },
    { geo: cone(0.42, 0.62, 14), color: 0xdcae4a, p: [0, 2.9, 0], r: [0.08, 0, 0.12] },
  ],

  pumpkin: (seed) => [
    ...ring(9).map(([s, c, a]): Part => ({ geo: sphere, color: 0xf2801e, p: [s * 0.52, 0.74, c * 0.52], s: [0.44, 0.76, 0.62], r: [0, a, 0] })),
    { geo: sphere, color: 0xd9691a, p: [0, 0.74, 0], s: [0.8, 0.68, 0.8] },
    rod([0, 1.35, 0], [0.18, 1.85, 0.05], 0.15, 0.1, 0x5b7a35),
    // Carved face on some of them
    ...(Math.floor(seed) % 2
      ? ([
          { geo: cone(0.18, 0.12, 3), color: 0xffe36a, p: [0.32, 0.98, 1.07], r: [Math.PI / 2, 0, 0], s: [1, 1, 1] },
          { geo: cone(0.18, 0.12, 3), color: 0xffe36a, p: [-0.32, 0.98, 1.07], r: [Math.PI / 2, 0, 0] },
          { geo: box(0.7, 0.16, 0.1, 0.04), color: 0xffe36a, p: [0, 0.52, 1.1] },
        ] as Part[])
      : []),
  ],

  hay: () => [
    { geo: cyl(1.0, 1.0, 1.5, 24), color: 0xe5bd57, p: [0, 0.98, 0], r: [0, 0, Math.PI / 2] },
    ...[0.76, -0.76].flatMap((x): Part[] => [0.8, 0.52, 0.24].map((r) => ({ geo: new THREE.TorusGeometry(r, 0.06, 5, 22), color: 0xc4953a, p: [x, 0.98, 0], r: [0, Math.PI / 2, 0] }))),
    { geo: new THREE.TorusGeometry(1.01, 0.04, 6, 26), color: 0xa8452e, p: [0.35, 0.98, 0], r: [0, Math.PI / 2, 0] },
    { geo: new THREE.TorusGeometry(1.01, 0.04, 6, 26), color: 0xa8452e, p: [-0.35, 0.98, 0], r: [0, Math.PI / 2, 0] },
  ],

  stump: () => [
    { geo: cyl(0.78, 0.98, 0.95, 13), color: 0x7a5238, p: [0, 0.46, 0] },
    { geo: cyl(0.72, 0.72, 0.05, 18), color: 0xe0b77e, p: [0, 0.95, 0] },
    { geo: new THREE.TorusGeometry(0.45, 0.025, 5, 20), color: 0xb98b54, p: [0, 0.98, 0], r: [Math.PI / 2, 0, 0] },
    { geo: new THREE.TorusGeometry(0.22, 0.025, 5, 16), color: 0xb98b54, p: [0, 0.98, 0], r: [Math.PI / 2, 0, 0] },
    ...ring(4, 0.5).map(([s, c]): Part => rod([s * 0.7, 0.3, c * 0.7], [s * 1.35, 0, c * 1.35], 0.2, 0.05, 0x6a4630)),
    rod([0.2, 0.9, 0.1], [0.75, 2.0, 0.3], 0.07, 0.06, 0xb0703a),
    { geo: box(0.55, 0.34, 0.1, 0.03), color: 0xcfd5dc, p: [0.02, 1.02, 0.08], r: [0, -0.3, 0.45] },
  ],

  lantern: () => {
    const g = 0xa9aca4;
    return [
      { geo: cyl(0.7, 0.78, 0.26, 6), color: 0x8f928a, p: [0, 0.13, 0] },
      { geo: cyl(0.27, 0.32, 1.0, 10), color: g, p: [0, 0.75, 0] },
      { geo: cyl(0.62, 0.42, 0.22, 6), color: g, p: [0, 1.33, 0] },
      { geo: box(0.62, 0.52, 0.62, 0.05), color: 0xffe08a, p: [0, 1.68, 0] },
      ...ring(4, Math.PI / 4).map(([s, c]): Part => ({ geo: box(0.13, 0.56, 0.13, 0.02), color: g, p: [s * 0.45, 1.68, c * 0.45] })),
      { geo: cyl(0.16, 1.05, 0.42, 6), color: 0x8f928a, p: [0, 2.14, 0] },
      { geo: smallSphere, color: g, p: [0, 2.45, 0], s: [0.17, 0.2, 0.17] },
    ];
  },

  bamboo: (seed) =>
    ring(6, seed).flatMap(([s, c, , i]): Part[] => {
      const h = 2.3 + ((i * 7) % 5) * 0.32;
      const x = s * 0.5;
      const z = c * 0.5;
      return [
        { geo: cyl(0.13, 0.14, h, 9), color: i % 2 ? 0x7cc04e : 0x9ad062, p: [x, h / 2, z] },
        ...[0.3, 0.55, 0.8].map((k): Part => ({ geo: cyl(0.165, 0.165, 0.07, 9), color: 0x4d8f38, p: [x, h * k, z] })),
        { geo: smallSphere, color: 0x4d9c3c, p: [x + 0.28, h * 0.92, z], s: [0.36, 0.05, 0.12], r: [0, i, -0.4] },
        { geo: smallSphere, color: 0x4d9c3c, p: [x - 0.24, h * 0.74, z + 0.1], s: [0.34, 0.05, 0.12], r: [0, i, 0.4] },
      ];
    }),

  bonsai: () => [
    { geo: box(1.9, 0.5, 1.4, 0.1), color: 0x2f5f86, p: [0, 0.3, 0] },
    { geo: box(1.7, 0.1, 1.2, 0.03), color: 0x5e8a45, p: [0, 0.56, 0] },
    rod([0, 0.5, 0], [0.35, 1.25, 0], 0.24, 0.18, 0x6b452e),
    rod([0.35, 1.25, 0], [-0.1, 1.95, 0.05], 0.18, 0.11, 0x6b452e),
    rod([0.35, 1.25, 0], [1.0, 1.6, 0.1], 0.1, 0.07, 0x6b452e),
    { geo: sphere, color: 0xf7a3bd, p: [-0.1, 2.15, 0.05], s: [0.85, 0.42, 0.72] },
    { geo: sphere, color: 0xf58cae, p: [1.0, 1.75, 0.1], s: [0.55, 0.3, 0.5] },
    { geo: sphere, color: 0xffc4d5, p: [-0.75, 1.65, 0.1], s: [0.5, 0.28, 0.45] },
  ],

  snowman: () => [
    { geo: sphere, color: 0xffffff, p: [0, 0.72, 0], s: [0.9, 0.84, 0.9] },
    { geo: sphere, color: 0xffffff, p: [0, 1.78, 0], s: [0.64, 0.6, 0.64] },
    { geo: sphere, color: 0xffffff, p: [0, 2.6, 0], s: [0.46, 0.44, 0.46] },
    { geo: new THREE.TorusGeometry(0.42, 0.12, 8, 20), color: 0xe92f45, p: [0, 2.24, 0], r: [Math.PI / 2, 0, 0] },
    { geo: box(0.2, 0.62, 0.1, 0.03), color: 0xe92f45, p: [0.26, 1.95, 0.55], r: [-0.1, 0.3, 0.1] },
    { geo: cone(0.09, 0.5, 8), color: 0xff7f2a, p: [0, 2.6, 0.65], r: [Math.PI / 2, 0, 0] },
    ...[-1, 1].map((s): Part => ({ geo: smallSphere, color: INK, p: [s * 0.17, 2.74, 0.4], s: [0.07, 0.07, 0.05] })),
    ...[1.6, 1.95].map((y): Part => ({ geo: smallSphere, color: INK, p: [0, y, 0.62], s: [0.07, 0.07, 0.05] })),
    rod([0.55, 1.85, 0], [1.3, 2.35, 0.1], 0.05, 0.03, 0x6b452e),
    rod([-0.55, 1.85, 0], [-1.3, 2.35, 0.1], 0.05, 0.03, 0x6b452e),
    { geo: cyl(0.6, 0.6, 0.07, 18), color: 0x22262f, p: [0, 2.97, 0] },
    { geo: cyl(0.38, 0.4, 0.5, 18), color: 0x22262f, p: [0, 3.22, 0] },
    { geo: cyl(0.41, 0.41, 0.11, 18), color: 0xe92f45, p: [0, 3.06, 0] },
  ],

  pine: () => [
    { geo: cyl(0.24, 0.3, 0.7, 9), color: 0x6b452e, p: [0, 0.3, 0] },
    ...[[1.25, 1.35, 1.1], [1.0, 1.2, 1.9], [0.7, 1.05, 2.65]].flatMap(([r, h, y]): Part[] => [
      { geo: cone(r, h, 10), color: 0x2f7a5a, p: [0, y, 0] },
      { geo: cone(r * 0.66, h * 0.66, 10), color: 0xffffff, p: [0, y + h * 0.2, 0] },
    ]),
  ],

  ice: (seed) => [
    { geo: sphere, color: 0xffffff, p: [0, 0.02, 0], s: [1.1, 0.26, 1.1] },
    { geo: cyl(0.12, 0.48, 2.2, 6), color: 0x7cc9f5, p: [0, 1.1, 0], r: [0.05, seed, 0.06] },
    ...ring(4, seed).map(([s, c, a, i]): Part => ({ geo: cyl(0.06, 0.3, 1.1 + (i % 2) * 0.45, 6), color: i % 2 ? 0xb5e4ff : 0x5cb2ea, p: [s * 0.48, 0.55, c * 0.48], r: [c * 0.4, a, -s * 0.4] })),
  ],

  gift: () => [
    { geo: box(1.35, 1.1, 1.35, 0.06), color: 0x2a9d6f, p: [0, 0.55, 0] },
    { geo: box(1.45, 0.24, 1.45, 0.05), color: 0x238a60, p: [0, 1.15, 0] },
    { geo: box(0.28, 1.3, 1.48, 0.02), color: 0xe92f45, p: [0, 0.64, 0] },
    { geo: box(1.48, 1.3, 0.28, 0.02), color: 0xe92f45, p: [0, 0.64, 0] },
    { geo: new THREE.TorusGeometry(0.24, 0.09, 8, 16), color: 0xe92f45, p: [0.26, 1.42, 0], r: [0.5, 0, 0.5] },
    { geo: new THREE.TorusGeometry(0.24, 0.09, 8, 16), color: 0xe92f45, p: [-0.26, 1.42, 0], r: [-0.5, 0, -0.5] },
  ],
};

export const propGeometry = (kind: PropKind, seed: number) => bake(BUILD[kind](seed));
