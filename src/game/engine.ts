import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Sfx } from "./audio";
import {
  ENEMIES, GARDENS, HEAD_START, LEVEL_NOTES, TANKS, UPGRADES,
  arenaSize, gardenIndex, gardenLevel, levelPlan, tankSpec,
} from "./config";
import { Effects, Overlay } from "./effects";
import { buildEnemy, buildPickup, buildTank, setFlash, type EnemyModel } from "./models";
import type { EnemyKind, Phase, Snapshot, TankId, Upgrade, UpgradeId } from "./types";
import { World } from "./world";

interface Enemy {
  kind: EnemyKind;
  model: EnemyModel;
  x: number; z: number; vx: number; vz: number; y: number;
  r: number; hp: number; maxHp: number; speed: number; damage: number;
  angle: number; t: number; emerge: number; flash: number; touchCd: number;
  fireT: number; mode: number; modeT: number; dirX: number; dirZ: number; spinDir: number;
  dead: boolean;
  /** Seconds left of being slowed by water */
  slow: number;
  /** Underground: can't be hit, can't touch */
  hidden: boolean;
  /** Leap start and landing point */
  sx: number; sz: number; tx: number; tz: number;
}

interface Shell {
  x: number; z: number; vx: number; vz: number; life: number; damage: number; pierce: number; hit: Enemy[];
}
interface Spit { x: number; z: number; vx: number; vz: number; life: number; damage: number; size: number; web: boolean }
interface Bomb { x0: number; z0: number; x1: number; z1: number; t: number; dur: number; r: number; damage: number; high: number }
interface Blast { x: number; z: number; r: number; hurt: number; bugs: number; color: number }
interface Pickup { kind: "repair" | "scatter"; mesh: THREE.Mesh; x: number; z: number; life: number }
interface Corpse { model: EnemyModel; t: number; vx: number; vz: number; vy: number; spin: number }

const BEST_KEY = "lawn-patrol-best";
const REACHED_KEY = "lawn-patrol-reached";
const TANK_KEY = "lawn-patrol-tank";
const BLAST_COLORS = [0xffa04a, 0xffe14a, 0xffffff, 0x4a4f5c];
const PLAYER_R = 0.95;
const COMBO_TIME = 3;
const MAX_SHOTS = 220;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const turn = (from: number, to: number, k: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

function load(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string | number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* Private mode: progress lasts for this visit only. */
  }
}

/** Who circles the tank on the title screen of each garden. */
const MENU_BUGS: EnemyKind[][] = [
  ["scuttler", "spitter", "scuttler", "wasp", "scuttler", "spitter"],
  ["scuttler", "stag", "wasp", "spitter", "wasp", "scuttler"],
  ["fizzer", "stag", "fizzer", "scuttler", "wasp", "spitter"],
  ["hopper", "snail", "hopper", "wasp", "fizzer", "snail"],
  ["weaver", "snail", "weaver", "hopper", "fizzer", "stag"],
];

export class Game {
  /** Written directly by the touch layer. x/y are -1..1 in screen space. */
  readonly touch = { mx: 0, my: 0, ax: 0, ay: 0, firing: false };

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 0.5, 160);
  private world: World;
  private fx: Effects;
  private overlay: Overlay;
  private sfx = new Sfx();
  private reached = Math.max(1, Number(load(REACHED_KEY)) || 1);
  private spec = tankSpec((load(TANK_KEY) as TankId) ?? "windup");
  private tank = buildTank(this.spec);
  private startGarden = 0;
  /** The minimap canvas, set by the HUD while it is on screen. */
  private map: HTMLCanvasElement | null = null;
  setMap = (el: HTMLCanvasElement | null) => {
    this.map = el;
    this.mapT = 0;
  };
  private mapT = 0;
  private shellMesh: THREE.InstancedMesh;
  private spitMesh: THREE.InstancedMesh;
  private bombMesh: THREE.InstancedMesh;
  private muzzle: THREE.Mesh;
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  private ray = new THREE.Raycaster();
  private env: THREE.Texture;

  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, down: false, movedAt: -1e9 };
  private isTouch = window.matchMedia("(pointer: coarse)").matches;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  private phase: Phase = "menu";
  private raf = 0;
  private last = 0;
  private time = 0;
  private emitT = 0;
  private abort = new AbortController();
  private ro: ResizeObserver;
  private w = 1;
  private h = 1;

  private enemies: Enemy[] = [];
  private shells: Shell[] = [];
  private spits: Spit[] = [];
  private bombs: Bomb[] = [];
  private blasts: Blast[] = [];
  private pickups: Pickup[] = [];
  private corpses: Corpse[] = [];
  private queue: EnemyKind[] = [];

  private p = {
    x: 0, z: 2, vx: 0, vz: 0, hp: 100, maxHp: 100, facing: Math.PI, aim: Math.PI,
    reload: 0, recoil: 0, boostT: 0, boostCd: 0, safe: 0, scatter: 0, web: 0, dead: false,
  };
  private stacks = {} as Record<UpgradeId, number>;
  private score = 0;
  private best = Number(load(BEST_KEY)) || 0;
  private newBest = false;
  private level = 1;
  private total = 0;
  private spawnT = 0;
  private clearT = 0;
  private overT = 0;
  private combo = 0;
  private comboT = 0;
  private kills = 0;
  private bestCombo = 0;
  private banner: Snapshot["banner"] = null;
  private bannerT = 0;
  private bannerId = 0;
  private choices: Upgrade[] = [];
  private shake = 0;
  private slow = 0;
  /** Curtain animation: -1 when idle */
  private wipeT = -1;
  private wipeTo = 0;
  private camPos = new THREE.Vector3(0, 6, 12);
  private camLook = new THREE.Vector3();
  private v = new THREE.Vector3();
  private o = new THREE.Object3D();
  private tint = new THREE.Color();

  constructor(
    private host: HTMLElement,
    overlayHost: HTMLElement,
    private onChange: (s: Snapshot) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.isTouch ? 1.5 : 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.domElement.className = "absolute inset-0 h-full w-full touch-none";
    host.append(r.domElement);

    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.32;

    this.world = new World(this.scene, this.isTouch);
    this.fx = new Effects(this.scene);
    this.overlay = new Overlay(overlayHost);

    const makeShots = (geo: THREE.BufferGeometry, color: number) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, toneMapped: false }), MAX_SHOTS);
      m.count = 0;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    const shellGeo = new THREE.SphereGeometry(0.2, 10, 8);
    shellGeo.scale(1, 1, 2.4);
    this.shellMesh = makeShots(shellGeo, 0xffffff);
    this.spitMesh = makeShots(new THREE.SphereGeometry(0.34, 14, 10), 0xffffff);
    this.spitMesh.setColorAt(0, new THREE.Color(0xffffff));
    this.bombMesh = makeShots(new THREE.IcosahedronGeometry(0.42, 1), 0x2a2030);

    const flash = new THREE.ConeGeometry(0.34, 1.0, 8);
    flash.rotateX(Math.PI / 2);
    this.muzzle = new THREE.Mesh(flash, new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false }));
    this.muzzle.position.set(0, 0.1, 2.1);
    this.muzzle.visible = false;
    if (this.spec.unlock > this.reached) this.spec = TANKS[0];
    // Returning players see the furthest garden they have opened.
    this.startGarden = Math.min(GARDENS.length - 1, gardenIndex(this.reached));
    this.mountTank();

    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.toMenu();
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ------------------------------------------------------- lifecycle --- */

  dispose() {
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.ro.disconnect();
    this.sfx.close();
    this.overlay.dispose();
    this.world.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  toMenu = () => {
    this.saveBest();
    this.reset();
    this.level = gardenLevel(this.startGarden);
    this.world.setLevel(this.level, true);
    this.phase = "menu";
    // A few bugs circle the tank behind the title.
    for (let i = 0; i < 6; i++) {
      const kinds = MENU_BUGS[this.startGarden];
      const e = this.addEnemy(kinds[i], 0, 0);
      e.emerge = 0;
      e.t = (i / 6) * Math.PI * 2;
    }
    this.emit();
  };

  start = () => {
    this.sfx.unlock();
    this.reset();
    this.phase = "playing";
    const level = gardenLevel(this.startGarden);
    // Skipping ahead comes with the upgrades you would have picked by then.
    for (const id of HEAD_START.slice(0, level - 1)) this.stacks[id]++;
    this.tank.setBarrels(this.spec.barrels + this.stacks.barrel);
    this.p.maxHp = this.p.hp = this.hullSize();
    this.camPos.set(0, 16, 16);
    this.world.setLevel(level, true);
    this.beginLevel(level);
    this.emit();
  };

  /** Title screen and between levels only. */
  chooseTank = (id: TankId) => {
    const spec = tankSpec(id);
    if ((this.phase !== "menu" && this.phase !== "upgrade") || spec.unlock > this.reached || spec === this.spec) return;
    const share = this.p.hp / this.p.maxHp;
    this.spec = spec;
    store(TANK_KEY, id);
    this.mountTank();
    this.p.maxHp = this.hullSize();
    this.p.hp = Math.max(1, Math.round(this.p.maxHp * share));
    this.fx.burst(this.p.x, 0.6, this.p.z, [spec.colors.main, spec.colors.light, 0xffffff], 26, 7, 0.28);
    this.sfx.pickup();
    this.emit();
  };

  chooseGarden = (i: number) => {
    if (this.phase !== "menu" || i === this.startGarden || gardenLevel(i) > this.reached) return;
    this.startGarden = i;
    this.toMenu();
  };

  private hullSize() {
    return this.spec.hull + 30 * this.stacks.hull;
  }

  private mountTank() {
    this.scene.remove(this.tank.root);
    this.muzzle.removeFromParent();
    this.tank.dispose();
    this.tank = buildTank(this.spec);
    this.tank.setBarrels(this.spec.barrels + (this.stacks.barrel || 0));
    this.muzzle.position.set(0, 0.1, this.tank.muzzleZ);
    (this.muzzle.material as THREE.MeshBasicMaterial).color.set(this.spec.shellColor);
    this.tank.turret.add(this.muzzle);
    this.scene.add(this.tank.root);
  }

  togglePause = () => {
    if (this.phase === "playing" && !this.p.dead) this.phase = "paused";
    else if (this.phase === "paused") {
      this.phase = "playing";
      this.sfx.unlock();
    } else return;
    this.mouse.down = false;
    this.emit();
  };

  toggleMute = () => {
    this.sfx.setMuted(!this.sfx.muted);
    this.emit();
  };

  boost = () => {
    const p = this.p;
    if (this.phase !== "playing" || p.dead || p.boostCd > 0) return;
    const m = this.moveInput();
    const len = Math.hypot(m.x, m.z);
    const dx = len > 0.1 ? m.x / len : Math.sin(p.facing);
    const dz = len > 0.1 ? m.z / len : Math.cos(p.facing);
    p.vx = dx * 27;
    p.vz = dz * 27;
    p.boostT = 0.24;
    p.web = 0;
    p.safe = Math.max(p.safe, 0.38);
    p.boostCd = this.boostTime();
    this.fx.burst(p.x, 0.3, p.z, [0xffffff, 0xcfe8b0, 0x8d5f3f], 14, 5, 0.26);
    this.sfx.boost();
  };

  pick = (id: UpgradeId) => {
    if (this.phase !== "upgrade" || !this.choices.some((c) => c.id === id)) return;
    const p = this.p;
    this.stacks[id]++;
    if (id === "hull") {
      p.maxHp += 30;
      p.hp = Math.min(p.maxHp, p.hp + 30);
    }
    if (id === "patch") p.hp = Math.min(p.maxHp, p.hp + 60);
    if (id === "barrel") this.tank.setBarrels(this.spec.barrels + this.stacks.barrel);
    this.sfx.pickup();
    const next = this.level + 1;
    if (gardenIndex(next) !== gardenIndex(this.level)) {
      this.phase = "travel";
      this.wipeT = 0;
      this.wipeTo = next;
    } else {
      this.phase = "playing";
      this.beginLevel(next);
    }
    this.emit();
  };

  /** Closes the curtain, swaps the garden behind it, then opens again. */
  private updateWipe(dt: number) {
    if (this.wipeT < 0) return;
    this.wipeT += dt;
    if (this.wipeT < 0.4) return this.overlay.cover(this.wipeT / 0.4);
    if (this.wipeTo) {
      const next = this.wipeTo;
      this.wipeTo = 0;
      this.overlay.cover(1);
      this.clearField();
      const p = this.p;
      Object.assign(p, { x: 0, z: 2, vx: 0, vz: 0, web: 0, hp: p.maxHp });
      this.phase = "playing";
      this.beginLevel(next);
      this.camPos.set(0, 15, 15);
      this.camLook.set(0, 0, 2);
      return;
    }
    const k = 1 - (this.wipeT - 0.45) / 0.5;
    this.overlay.cover(Math.min(1, Math.max(0, k)));
    if (k <= 0) this.wipeT = -1;
  }

  private clearField() {
    for (const e of this.enemies) this.scene.remove(e.model.root);
    for (const c of this.corpses) this.scene.remove(c.model.root);
    for (const k of this.pickups) this.scene.remove(k.mesh);
    this.enemies = [];
    this.corpses = [];
    this.pickups = [];
    this.shells = [];
    this.spits = [];
    this.bombs = [];
    this.blasts = [];
    this.fx.clear();
  }

  private reset() {
    this.clearField();
    this.queue = [];
    this.wipeT = -1;
    this.wipeTo = 0;
    this.overlay.cover(0);
    Object.assign(this.p, {
      x: 0, z: 2, vx: 0, vz: 0, hp: 100, maxHp: 100, facing: Math.PI, aim: Math.PI,
      reload: 0, recoil: 0, boostT: 0, boostCd: 0, safe: 0, scatter: 0, web: 0, dead: false,
    });
    for (const u of UPGRADES) this.stacks[u.id] = 0;
    this.tank.setBarrels(this.spec.barrels);
    this.p.hp = this.p.maxHp = this.hullSize();
    this.tank.root.visible = true;
    this.score = this.combo = this.comboT = this.kills = this.bestCombo = 0;
    this.newBest = false;
    this.level = 1;
    this.total = 0;
    this.clearT = this.overT = this.slow = this.shake = 0;
    this.banner = null;
    this.mouse.down = false;
  }

  private beginLevel(n: number) {
    this.level = n;
    const plan = levelPlan(n);
    const before = this.world.garden;
    const size = arenaSize(n);
    const grows = size > this.world.arena;
    if (n > this.reached) {
      this.reached = n;
      store(REACHED_KEY, n);
    }
    if (this.world.level !== n) this.world.setLevel(n);
    this.queue = [];
    const pool = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => ENEMIES[k].weight > 0 && ENEMIES[k].from <= n);
    // Plain scuttlers make way for newer bugs as the levels climb.
    const weigh = (k: EnemyKind) => ENEMIES[k].weight * (k === "scuttler" ? Math.max(0.35, 1.07 - n * 0.07) : 1);
    const sum = pool.reduce((s, k) => s + weigh(k), 0);
    for (let i = 0; i < plan.count; i++) {
      let roll = Math.random() * sum;
      this.queue.push(pool.find((k) => (roll -= weigh(k)) <= 0) ?? "scuttler");
    }
    // Always introduce the level's new enemy early.
    const fresh = pool.find((k) => ENEMIES[k].from === n);
    if (fresh) this.queue[1] = this.queue[3] = fresh;
    if (plan.boss) this.queue.unshift(plan.boss);
    this.total = this.queue.length;
    this.spawnT = grows ? 2.1 : 1.5;
    this.clearT = 0;
    const note =
      LEVEL_NOTES[n] ??
      (plan.boss ? `${ENEMIES[plan.boss].name} is back, and angrier` : `${this.total} bugs, faster and tougher`);
    const moved = before !== gardenIndex(n);
    this.say(
      moved ? GARDENS[gardenIndex(n) % GARDENS.length].name : `Level ${n}`,
      moved ? `Level ${n}. ${note}` : note,
      moved ? 3.2 : 2.6,
      grows ? `Ground grows to ${size * 2} x ${size * 2} m` : undefined,
    );
    this.sfx.level();
  }

  private say(title: string, sub: string, dur: number, extra?: string) {
    this.banner = { id: ++this.bannerId, title, sub, extra };
    this.bannerT = dur;
    this.emit();
  }

  private emit() {
    const p = this.p;
    const boss = this.enemies.find((e) => ENEMIES[e.kind].weight === 0 && !e.dead);
    this.emitT = 0.1;
    this.onChange({
      phase: this.phase,
      score: this.score,
      best: this.best,
      newBest: this.newBest,
      level: this.level,
      reached: this.reached,
      tank: this.spec.id,
      startGarden: this.startGarden,
      nextSize: arenaSize(this.level + 1) * 2,
      hp: Math.max(0, Math.ceil(p.hp)),
      maxHp: p.maxHp,
      combo: this.multiplier(),
      comboLeft: this.comboT / COMBO_TIME,
      left: this.queue.length + this.enemies.length,
      total: this.total,
      boost: 1 - p.boostCd / this.boostTime(),
      scatter: p.scatter / 8,
      boss: boss ? { name: ENEMIES[boss.kind].name, hp: Math.max(0, boss.hp / boss.maxHp) } : null,
      banner: this.banner,
      choices: this.choices,
      muted: this.sfx.muted,
      kills: this.kills,
      bestCombo: this.bestCombo,
      touch: this.isTouch,
    });
  }

  /* ----------------------------------------------------------- input --- */

  private bind() {
    const opt = { signal: this.abort.signal };
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyM" && !e.repeat) return this.toggleMute();
      if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) return this.togglePause();
      if (this.phase === "upgrade" && !e.repeat) {
        const i = ["Digit1", "Digit2", "Digit3"].indexOf(e.code);
        const j = ["Numpad1", "Numpad2", "Numpad3"].indexOf(e.code);
        const c = this.choices[Math.max(i, j)];
        if (c) this.pick(c.id);
        if (e.code === "KeyT") {
          const open = TANKS.filter((t) => t.unlock <= this.reached);
          this.chooseTank(open[(open.indexOf(this.spec) + 1) % open.length].id);
        }
        return;
      }
      if (this.phase !== "playing") return;
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code.startsWith("Shift") && !e.repeat) this.boost();
      this.keys.add(e.code);
    }, opt);
    window.addEventListener("keyup", (e) => this.keys.delete(e.code), opt);
    window.addEventListener("blur", () => {
      this.keys.clear();
      if (this.phase === "playing") this.togglePause();
    }, opt);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.phase === "playing") this.togglePause();
    }, opt);
    window.addEventListener("pointerdown", (e) => {
      const touch = e.pointerType === "touch";
      if (touch !== this.isTouch) {
        this.isTouch = touch;
        this.emit();
      }
    }, { ...opt, capture: true });
    this.host.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const b = this.host.getBoundingClientRect();
      this.mouse.x = ((e.clientX - b.left) / b.width) * 2 - 1;
      this.mouse.y = -((e.clientY - b.top) / b.height) * 2 + 1;
      this.mouse.movedAt = this.time;
    }, opt);
    this.host.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.boost();
    }, opt);
    window.addEventListener("pointerup", () => (this.mouse.down = false), opt);
    this.host.addEventListener("contextmenu", (e) => e.preventDefault(), opt);
  }

  private moveInput() {
    const k = this.keys;
    let x = this.touch.mx;
    let z = this.touch.my;
    if (k.has("KeyA") || k.has("ArrowLeft")) x -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) x += 1;
    if (k.has("KeyW") || k.has("ArrowUp")) z -= 1;
    if (k.has("KeyS") || k.has("ArrowDown")) z += 1;
    const l = Math.hypot(x, z);
    return l > 1 ? { x: x / l, z: z / l } : { x, z };
  }

  /* ------------------------------------------------------------ loop --- */

  private resize() {
    this.w = Math.max(1, this.host.clientWidth);
    this.h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.fov = this.w < this.h ? 54 : 46;
    this.camera.updateProjectionMatrix();
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = Math.min(0.05, (now - this.last) / 1000 || 0);
    this.last = now;
    this.time += raw;

    if (this.phase === "menu") this.updateMenu(raw);
    else if (this.phase === "playing") {
      let dt = raw;
      if (this.slow > 0) {
        this.slow -= raw;
        dt *= 0.3;
      }
      this.update(dt);
    }
    this.updateWipe(raw);
    const live = this.phase !== "paused";
    if (live) {
      this.fx.update(raw);
      this.updateCorpses(raw);
      this.world.update(raw, this.p.x, this.p.z);
      this.updateCamera(raw);
    }
    this.drawShots();
    this.drawArrows();
    this.drawMap(raw);
    this.renderer.render(this.scene, this.camera);

    if (this.phase === "playing") {
      this.emitT -= raw;
      if (this.emitT <= 0) this.emit();
    }
  };

  private updateMenu(dt: number) {
    for (const e of this.enemies) {
      e.t += dt * 0.32;
      const d = e.kind === "wasp" ? 3.6 : 5.8;
      e.x = Math.sin(e.t) * d;
      e.z = 2 + Math.cos(e.t) * d;
      e.angle = e.t + Math.PI / 2;
      e.vx = 3;
      this.poseEnemy(e, dt);
    }
    const p = this.p;
    p.aim = Math.PI * 0.15 + Math.sin(this.time * 0.5) * 0.7;
    p.facing = 0.35;
    this.poseTank(dt, 0);
  }

  private update(dt: number) {
    const p = this.p;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner = null;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;

    if (!p.dead) this.updatePlayer(dt);
    this.updateSpawns(dt);
    this.updateEnemies(dt);
    this.updateShells(dt);
    this.updateSpits(dt);
    this.updateBombs(dt);
    this.resolveBlasts();
    this.fx.updateMarks(dt);
    this.updatePickups(dt);

    if (p.dead) {
      this.overT -= dt;
      if (this.overT <= 0) {
        this.phase = "over";
        this.banner = null;
        this.sfx.over();
        this.emit();
      }
      return;
    }
    if (!this.queue.length && !this.enemies.length) {
      if (this.clearT <= 0) {
        this.clearT = 1.7;
        const bonus = this.level * 250;
        this.addScore(bonus);
        this.spits = [];
        this.bombs = [];
        this.fx.clearMarks();
        this.say("Lawn clear", `+${bonus} bonus`, 1.7);
        this.sfx.level();
      } else if ((this.clearT -= dt) <= 0.02) {
        this.offerUpgrades();
      }
    }
  }

  private offerUpgrades() {
    const p = this.p;
    const open = UPGRADES.filter((u) => this.stacks[u.id] < u.max && (u.id !== "patch" || p.hp < p.maxHp - 15));
    for (let i = open.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [open[i], open[j]] = [open[j], open[i]];
    }
    this.choices = open.slice(0, 3);
    if (this.level + 1 > this.reached) {
      this.reached = this.level + 1;
      store(REACHED_KEY, this.reached);
    }
    this.phase = "upgrade";
    this.shells = [];
    this.banner = null;
    this.mouse.down = false;
    this.emit();
  }

  /* ---------------------------------------------------------- player --- */

  private boostTime() {
    return 2.4 * 0.75 ** (this.stacks.boost || 0);
  }

  private multiplier() {
    return Math.min(8, 1 + Math.floor(this.combo / 5));
  }

  private updatePlayer(dt: number) {
    const p = this.p;
    const m = this.moveInput();
    p.web = Math.max(0, p.web - dt);
    const speed = 9.2 * this.spec.speed * (1 + this.stacks.tracks * 0.12) * (p.web > 0 ? 0.42 : 1);
    p.boostCd = Math.max(0, p.boostCd - dt);
    p.safe = Math.max(0, p.safe - dt);
    p.scatter = Math.max(0, p.scatter - dt);
    if (p.boostT > 0) p.boostT -= dt;
    else {
      const k = damp(this.world.grip, dt);
      p.vx += (m.x * speed - p.vx) * k;
      p.vz += (m.z * speed - p.vz) * k;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.collide(p, PLAYER_R);
    const v = Math.hypot(p.vx, p.vz);
    if (v > 0.6) p.facing = turn(p.facing, Math.atan2(p.vx, p.vz), damp(12, dt));

    // Aim: stick, then a recently moved mouse, otherwise lock onto the nearest bug.
    const t = this.touch;
    let target: number | null = null;
    const stick = Math.hypot(t.ax, t.ay) > 0.3;
    const mouse = !this.isTouch && (this.mouse.down || this.time - this.mouse.movedAt < 2.2);
    if (stick) target = Math.atan2(t.ax, t.ay);
    else if (mouse) {
      this.ray.setFromCamera(new THREE.Vector2(this.mouse.x, this.mouse.y), this.camera);
      if (this.ray.ray.intersectPlane(this.ground, this.v)) target = Math.atan2(this.v.x - p.x, this.v.z - p.z);
    } else target = this.autoAim();
    if (target === null && v > 0.6) target = p.facing;
    if (target !== null) p.aim = turn(p.aim, target, damp(22, dt));

    p.reload -= dt;
    if ((this.keys.has("Space") || this.mouse.down || t.firing) && p.reload <= 0) this.fire();
    this.poseTank(dt, v);
  }

  private autoAim(): number | null {
    const p = this.p;
    let best: Enemy | null = null;
    let bestD = 26;
    for (const e of this.enemies) {
      if (e.emerge > 0.35 || e.hidden) continue;
      let d = Math.hypot(e.x - p.x, e.z - p.z) - e.r;
      if (this.blocked(p.x, p.z, e.x, e.z)) d += 9;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return null;
    const lead = Math.hypot(best.x - p.x, best.z - p.z) / this.spec.shellSpeed;
    return Math.atan2(best.x + best.vx * lead - p.x, best.z + best.vz * lead - p.z);
  }

  private blocked(x1: number, z1: number, x2: number, z2: number) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const l2 = dx * dx + dz * dz || 1;
    return this.world.colliders.some((c) => {
      const t = clamp(((c.x - x1) * dx + (c.z - z1) * dz) / l2, 0, 1);
      return Math.hypot(x1 + dx * t - c.x, z1 + dz * t - c.z) < c.r;
    });
  }

  private fire() {
    const p = this.p;
    const g = this.spec;
    p.reload = g.reload / (1 + this.stacks.loader * 0.2);
    p.recoil = 1;
    const barrels = g.barrels + this.stacks.barrel;
    const damage = g.damage * (1 + this.stacks.damage * 0.3) * (this.stacks.barrel ? 0.78 : 1);
    const fan = p.scatter > 0 ? [-0.24, 0, 0.24] : [0];
    for (const f of fan) {
      for (let i = 0; i < barrels; i++) {
        if (this.shells.length >= MAX_SHOTS) break;
        const off = (i - (barrels - 1) / 2) * 0.3;
        const a = p.aim + f + off * 0.05 + (g.slow ? (Math.random() - 0.5) * 0.16 : 0);
        const sx = Math.sin(a);
        const cz = Math.cos(a);
        this.shells.push({
          x: p.x + Math.sin(p.aim) * 1.5 + Math.cos(p.aim) * off,
          z: p.z + Math.cos(p.aim) * 1.5 - Math.sin(p.aim) * off,
          vx: sx * g.shellSpeed, vz: cz * g.shellSpeed, life: g.shellLife, damage, pierce: g.pierce + this.stacks.pierce, hit: [],
        });
      }
    }
    if (g.splash) this.addShake(0.12);
    this.sfx.shot(g.id);
  }

  private hurtPlayer(amount: number) {
    const p = this.p;
    if (p.safe > 0 || p.dead || this.clearT > 0) return;
    p.hp -= amount;
    p.safe = 0.45;
    this.addShake(0.5);
    this.overlay.hurt();
    this.sfx.hurt();
    this.fx.burst(p.x, 1, p.z, [this.spec.colors.light, 0xd9dee6], 8, 6, 0.2);
    if (p.hp <= 0) {
      p.dead = true;
      this.overT = 1.1;
      this.slow = 0.9;
      this.combo = 0;
      this.tank.root.visible = false;
      this.fx.burst(p.x, 0.8, p.z, [this.spec.colors.main, this.spec.colors.light, 0xffc62e, 0x23272f], 70, 12, 0.42);
      this.fx.ring(p.x, p.z, 6, 0xffffff, 0.7);
      this.sfx.pop(true);
      this.addShake(1);
      this.saveBest();
    }
    this.emit();
  }

  private saveBest() {
    if (this.score <= this.best) return;
    this.best = this.score;
    this.newBest = true;
    store(BEST_KEY, this.best);
  }

  private poseTank(dt: number, speed: number) {
    const p = this.p;
    const { root, chassis, turret, barrel, key } = this.tank;
    p.recoil = Math.max(0, p.recoil - dt * 9);
    root.position.set(p.x, 0, p.z);
    chassis.rotation.set(-speed * 0.004, p.facing, 0);
    chassis.position.y = speed > 1 ? Math.abs(Math.sin(this.time * 22)) * 0.035 : 0;
    turret.rotation.y = p.aim;
    barrel.position.z = -p.recoil * (this.spec.slow ? 0.06 : this.spec.reload > 0.4 ? 0.42 : 0.28);
    this.muzzle.visible = p.recoil > 0.55;
    this.muzzle.scale.set(0.6 + p.recoil * 0.6 + this.stacks.barrel * 0.4, 1, p.recoil);
    key.rotation.z += dt * (1.5 + speed * 1.1);
  }

  /** Pushes a body out of props and keeps it inside the fence. */
  private collide(b: { x: number; z: number }, r: number, props = true) {
    let hit = false;
    if (props) {
      for (const c of this.world.colliders) {
        const dx = b.x - c.x;
        const dz = b.z - c.z;
        const d = Math.hypot(dx, dz) || 0.001;
        const min = c.r + r;
        if (d < min) {
          b.x = c.x + (dx / d) * min;
          b.z = c.z + (dz / d) * min;
          hit = true;
        }
      }
    }
    const lim = this.world.arena + 0.9 - r;
    if (Math.abs(b.x) > lim || Math.abs(b.z) > lim) hit = true;
    b.x = clamp(b.x, -lim, lim);
    b.z = clamp(b.z, -lim, lim);
    return hit;
  }

  /* --------------------------------------------------------- enemies --- */

  private updateSpawns(dt: number) {
    if (!this.queue.length || this.p.dead) return;
    const plan = levelPlan(this.level);
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.enemies.length >= plan.maxAlive) return;
    this.spawnT = plan.spawnGap * (0.7 + Math.random() * 0.6);
    const kind = this.queue.shift()!;
    const holes = this.world.burrows.filter(([x, z]) => Math.hypot(x - this.p.x, z - this.p.z) > 9);
    // Level 1 starts with bugs in view so the first shot comes quickly.
    const near = holes.sort((a, b) => Math.hypot(a[0] - this.p.x, a[1] - this.p.z) - Math.hypot(b[0] - this.p.x, b[1] - this.p.z));
    const span = this.level === 1 ? 3 : 5;
    const [x, z] = near[Math.floor(Math.random() * Math.min(span, near.length))];
    this.addEnemy(kind, x + (Math.random() - 0.5), z + (Math.random() - 0.5));
    this.fx.burst(x, 0.3, z, [0x8d5f3f, 0x64402a, 0x7a4f33], ENEMIES[kind].weight ? 12 : 40, ENEMIES[kind].weight ? 6 : 10, 0.3);
    if (!ENEMIES[kind].weight) this.addShake(0.8);
  }

  private addEnemy(kind: EnemyKind, x: number, z: number) {
    const s = ENEMIES[kind];
    const plan = levelPlan(this.level);
    const model = buildEnemy(kind);
    this.scene.add(model.root);
    const hp = s.hp * (kind === "queen" ? this.level / 5 : kind === "mole" ? this.level / 10 : plan.hp);
    const e: Enemy = {
      kind, model, x, z, vx: 0, vz: 0, y: 0, r: s.radius, hp, maxHp: hp,
      speed: s.speed * plan.speed * (0.9 + Math.random() * 0.2), damage: s.damage * plan.damage,
      angle: Math.atan2(this.p.x - x, this.p.z - z), t: Math.random() * 10, emerge: 0.7, flash: 0,
      touchCd: 0, fireT: 1 + Math.random() * 1.5, mode: 0, modeT: 1.5 + Math.random() * 1.5,
      dirX: 0, dirZ: 1, spinDir: Math.random() < 0.5 ? -1 : 1, dead: false,
      slow: 0, hidden: false, sx: x, sz: z, tx: x, tz: z,
    };
    this.enemies.push(e);
    this.poseEnemy(e, 0);
    return e;
  }

  private updateEnemies(dt: number) {
    const p = this.p;
    const plan = levelPlan(this.level);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.touchCd = Math.max(0, e.touchCd - dt);
      e.slow = Math.max(0, e.slow - dt);
      if (e.emerge > 0) {
        e.emerge -= dt;
        this.poseEnemy(e, dt);
        continue;
      }
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const nx = dx / d;
      const nz = dz / d;
      let wx = nx * e.speed;
      let wz = nz * e.speed;
      let grip = 7;
      let look = Math.atan2(nx, nz);

      // Leaping hoppers and the burrowing mole steer themselves.
      if ((e.kind === "hopper" && this.leap(e, dt)) || (e.kind === "mole" && this.updateMole(e, dt, nx, nz, d, look))) {
        this.poseEnemy(e, dt);
        continue;
      }

      if (p.dead) {
        // Victory wander
        wx = Math.sin(e.t * 0.8 + e.spinDir) * 2;
        wz = Math.cos(e.t * 0.8 + e.spinDir) * 2;
        look = Math.atan2(wx, wz);
      } else if (e.kind === "scuttler") {
        const w = Math.sin(e.t * 2.6) * 0.45;
        wx += -nz * w * e.speed;
        wz += nx * w * e.speed;
        look = Math.atan2(wx, wz);
      } else if (e.kind === "spitter") {
        const far = d > 11 ? 1 : d < 7 ? -1 : 0;
        wx = (nx * far - nz * e.spinDir * 0.55) * e.speed;
        wz = (nz * far + nx * e.spinDir * 0.55) * e.speed;
        e.fireT -= dt * plan.fireRate;
        if (e.fireT <= 0 && d < 17) {
          e.fireT = 2.3;
          this.spitAt(e, look, plan.shotSpeed, 0.95);
        }
      } else if (e.kind === "wasp") {
        e.modeT -= dt;
        if (e.mode === 0) {
          const pull = clamp((d - 7) / 3, -1, 1);
          wx = (nx * pull - nz * e.spinDir) * e.speed * 0.8;
          wz = (nz * pull + nx * e.spinDir) * e.speed * 0.8;
          if (e.modeT <= 0 && d < 11) {
            e.mode = 1;
            e.modeT = 0.4;
          }
        } else if (e.mode === 1) {
          // Rears back before the swoop
          wx = -nx * 3;
          wz = -nz * 3;
          e.dirX = nx;
          e.dirZ = nz;
          if (e.modeT <= 0) {
            e.mode = 2;
            e.modeT = 0.75;
          }
        } else {
          wx = e.dirX * e.speed * 2;
          wz = e.dirZ * e.speed * 2;
          look = Math.atan2(e.dirX, e.dirZ);
          grip = 12;
          if (e.modeT <= 0) {
            e.mode = 0;
            e.modeT = 1.6 + Math.random();
          }
        }
      } else if (e.kind === "stag") {
        e.modeT -= dt;
        if (e.mode === 0) {
          if (e.modeT <= 0 && d < 13 && !this.blocked(e.x, e.z, p.x, p.z)) {
            e.mode = 1;
            e.modeT = 0.75;
          }
        } else if (e.mode === 1) {
          wx = -nx * 1.2;
          wz = -nz * 1.2;
          e.dirX = nx;
          e.dirZ = nz;
          if (Math.random() < dt * 24) this.fx.burst(e.x - nx, 0.2, e.z - nz, [0x8d5f3f, 0x6fbf4c], 2, 4, 0.22);
          if (e.modeT <= 0) {
            e.mode = 2;
            e.modeT = 0.85;
          }
        } else {
          wx = e.dirX * 15 * plan.speed;
          wz = e.dirZ * 15 * plan.speed;
          look = Math.atan2(e.dirX, e.dirZ);
          grip = 14;
          if (e.modeT <= 0) {
            e.mode = 0;
            e.modeT = 2.2;
          }
        }
      } else if (e.kind === "fizzer") {
        if (e.mode === 0 && d < 3.1) {
          e.mode = 1;
          e.modeT = 0.62;
          this.fx.mark(e.x, e.z, 3.4, 0.62);
        }
        if (e.mode === 1) {
          wx = wz = 0;
          grip = 14;
          if ((e.modeT -= dt) <= 0) {
            // Went off by itself: no points
            e.dead = true;
            this.scene.remove(e.model.root);
            this.blast(e.x, e.z, 3.4, e.damage, 60, 0xff6a1a);
            continue;
          }
        }
      } else if (e.kind === "hopper") {
        wx *= 0.4;
        wz *= 0.4;
        e.modeT -= dt * plan.fireRate;
        if (e.modeT <= 0) {
          const far = Math.min(1, 9 / d);
          const lim = this.world.arena - 1;
          e.mode = 1;
          e.modeT = 0;
          e.sx = e.x;
          e.sz = e.z;
          e.tx = clamp(e.x + dx * far + p.vx * 0.3, -lim, lim);
          e.tz = clamp(e.z + dz * far + p.vz * 0.3, -lim, lim);
          this.fx.mark(e.tx, e.tz, 2.3, 0.85);
        }
      } else if (e.kind === "snail") {
        const far = d > 13 ? 1 : d < 8 ? -0.7 : 0;
        wx = nx * far * e.speed;
        wz = nz * far * e.speed;
        e.fireT -= dt * plan.fireRate * 0.8;
        if (e.fireT <= 0 && d < 21) {
          e.fireT = 3;
          e.flash = 0.05;
          this.lob(e, p.x + p.vx * 0.55, p.z + p.vz * 0.55, 2.7, 1.25);
        }
      } else if (e.kind === "weaver") {
        // Circles while you are free, rushes once you are stuck
        if (p.web <= 0) {
          const far = d > 9 ? 1 : d < 6 ? -1 : 0;
          wx = (nx * far * 0.8 - nz * e.spinDir * 0.75) * e.speed;
          wz = (nz * far * 0.8 + nx * e.spinDir * 0.75) * e.speed;
        } else {
          wx *= 1.5;
          wz *= 1.5;
        }
        e.fireT -= dt * plan.fireRate;
        if (e.fireT <= 0 && d < 15) {
          e.fireT = 2.6;
          this.spitAt(e, look, plan.shotSpeed * 1.05, 1.35, true);
        }
      } else if (e.kind === "mole") {
        wx = wz = 0;
      } else {
        this.updateQueen(e, dt, d, look, plan.shotSpeed);
        if (e.mode !== 0) wx = wz = 0;
      }

      if (e.slow > 0) {
        const s = ENEMIES[e.kind].weight ? 0.45 : 0.8;
        wx *= s;
        wz *= s;
        if (Math.random() < dt * 8) this.fx.burst(e.x, 0.8, e.z, [0x9be8ff], 1, 3, 0.14);
      }

      for (const o of this.enemies) {
        if (o === e || o.dead || o.hidden || o.emerge > 0) continue;
        const ox = e.x - o.x;
        const oz = e.z - o.z;
        const od = Math.hypot(ox, oz) || 0.01;
        const min = (e.r + o.r) * 1.05;
        if (od < min) {
          const f = ((min - od) / min) * 14 * (o.r / e.r);
          wx += (ox / od) * f;
          wz += (oz / od) * f;
        }
      }

      const k = damp(grip, dt);
      e.vx += (wx - e.vx) * k;
      e.vz += (wz - e.vz) * k;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      const bumped = this.collide(e, e.r * 0.85, e.kind !== "wasp");
      if (bumped) {
        if (e.kind === "stag" && e.mode === 2) {
          // Stunned after hitting something solid
          e.mode = 0;
          e.modeT = 2.6;
          e.vx *= -0.3;
          e.vz *= -0.3;
          this.addShake(0.25);
        } else if (e.kind !== "wasp") {
          // Slide around cover instead of pushing into it
          e.x += -nz * e.spinDir * e.speed * 0.7 * dt;
          e.z += nx * e.spinDir * e.speed * 0.7 * dt;
        } else e.spinDir *= -1;
      }
      e.angle = turn(e.angle, look, damp(9, dt));

      if (!p.dead) {
        const cd = Math.hypot(p.x - e.x, p.z - e.z);
        const min = e.r + PLAYER_R - 0.15;
        if (cd < min) {
          if (p.boostT > 0 && e.touchCd <= 0) {
            e.touchCd = 0.5;
            this.hitEnemy(e, 35 + this.stacks.damage * 8, Math.sin(p.facing) * 9, Math.cos(p.facing) * 9);
          } else if (e.touchCd <= 0) {
            e.touchCd = 0.8;
            this.hurtPlayer(e.damage);
            if (e.r < 2) {
              e.vx = -nx * 9;
              e.vz = -nz * 9;
            }
          }
          if (e.kind !== "wasp") {
            const heavy = e.r > 1.2 ? 0.9 : 0.4;
            const push = min - cd;
            p.x += nx * push * heavy;
            p.z += nz * push * heavy;
            e.x -= nx * push * (1 - heavy);
            e.z -= nz * push * (1 - heavy);
          }
        }
      }
      if (!e.dead) this.poseEnemy(e, dt);
    }
    if (!p.dead) this.collide(p, PLAYER_R);
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  /** Returns true while the hopper is in the air. */
  private leap(e: Enemy, dt: number) {
    if (e.mode !== 1) return false;
    e.modeT += dt / 0.85;
    const k = Math.min(1, e.modeT);
    e.vx = e.vz = 0;
    e.x = e.sx + (e.tx - e.sx) * k;
    e.z = e.sz + (e.tz - e.sz) * k;
    e.y = Math.sin(k * Math.PI) * 3.6;
    e.angle = Math.atan2(e.tx - e.sx, e.tz - e.sz);
    if (k < 1) return true;
    e.mode = 0;
    e.modeT = 1.3 + Math.random() * 0.9;
    e.y = 0;
    this.collide(e, e.r);
    this.fx.ring(e.x, e.z, 2.6, 0xffffff, 0.3);
    this.fx.burst(e.x, 0.2, e.z, [0x8d5f3f, 0x6fbf4c], 8, 5, 0.2);
    if (Math.hypot(this.p.x - e.x, this.p.z - e.z) < 2.3 + PLAYER_R * 0.6) this.hurtPlayer(e.damage);
    return true;
  }

  /** 0 tunnel toward the player, 1 aim, 2 up and throwing. True while underground. */
  private updateMole(e: Enemy, dt: number, nx: number, nz: number, d: number, look: number) {
    const tier = this.level / 10;
    const plan = levelPlan(this.level);
    if (e.t < 90 && e.mode === 0 && !e.hidden) {
      // First appearance: stay up for a moment
      e.mode = 2;
      e.modeT = 2.2;
      e.fireT = 0.8;
    }
    e.modeT -= dt;
    if (e.mode === 2) {
      if (this.p.dead) return false;
      e.fireT -= dt * plan.fireRate * 0.6;
      if (e.fireT <= 0) {
        e.fireT = 1.05;
        for (let i = 0; i < 2 + Math.round(tier); i++) {
          const a = Math.random() * 6.28;
          const o = i ? 3.4 : 0;
          this.lob(e, this.p.x + this.p.vx * 0.4 + Math.sin(a) * o, this.p.z + this.p.vz * 0.4 + Math.cos(a) * o, 2.5, 1.1);
        }
      }
      if (e.modeT <= 0) {
        e.mode = 0;
        e.modeT = 1.5 + Math.random();
        e.hidden = true;
        this.fx.burst(e.x, 0.4, e.z, [0x8d5f3f, 0x64402a, 0x7a4f33], 34, 9, 0.36);
      }
      return false;
    }
    e.angle = look;
    e.vx = e.vz = 0;
    if (e.mode === 0) {
      const v = Math.min(e.speed * 1.15, d * 5);
      e.x += nx * v * dt;
      e.z += nz * v * dt;
      this.collide(e, e.r, false);
      this.fx.burst(e.x, 0.1, e.z, [0x8d5f3f, 0x64402a], 1, 4, 0.34);
      if (e.modeT <= 0 && d < 5) {
        e.mode = 1;
        e.modeT = Math.max(0.6, 0.95 - tier * 0.1);
        this.fx.mark(e.x, e.z, 3.7, e.modeT);
      }
    } else if (e.modeT <= 0) {
      e.mode = 2;
      e.modeT = 3.6;
      e.fireT = 0.7;
      e.hidden = false;
      this.blast(e.x, e.z, 3.7, e.damage, 0, 0x8d5f3f);
      const n = Math.min(24, 10 + Math.round(tier * 4));
      const off = Math.random() * 6;
      for (let i = 0; i < n; i++) this.spitAt(e, off + (i / n) * Math.PI * 2, plan.shotSpeed * 0.65, 0.85);
      return false;
    }
    return true;
  }

  private lob(e: Enemy, x: number, z: number, r: number, dur: number) {
    const lim = this.world.arena;
    const x1 = clamp(x, -lim, lim);
    const z1 = clamp(z, -lim, lim);
    this.bombs.push({ x0: e.x, z0: e.z, x1, z1, t: 0, dur, r, damage: e.damage * 0.85, high: 5.5 });
    this.fx.mark(x1, z1, r, dur);
    this.sfx.lob();
  }

  private updateBombs(dt: number) {
    this.bombs = this.bombs.filter((b) => {
      b.t += dt;
      if (b.t < b.dur) return true;
      this.blast(b.x1, b.z1, b.r, b.damage, 0, 0xff6a1a);
      return false;
    });
  }

  /** `hurt` is dealt to the player, `bugs` to every bug in range. */
  private blast(x: number, z: number, r: number, hurt: number, bugs: number, color: number) {
    this.blasts.push({ x, z, r, hurt, bugs, color });
  }

  /** Runs after everything has moved. A blast can set off more blasts. */
  private resolveBlasts() {
    for (let n = 0; this.blasts.length && n < 60; n++) {
      const b = this.blasts.shift()!;
      this.fx.ring(b.x, b.z, b.r * 1.15, b.color, 0.35);
      this.fx.burst(b.x, 0.7, b.z, [b.color, ...BLAST_COLORS], 16, 5 + b.r * 1.5, 0.3);
      this.sfx.pop(b.r > 3);
      this.addShake(b.r * 0.06);
      if (b.bugs > 0) {
        for (const e of this.enemies) {
          if (e.dead || e.hidden || e.emerge > 0.35) continue;
          const dx = e.x - b.x;
          const dz = e.z - b.z;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d > b.r + e.r * 0.7) continue;
          const f = 1 - 0.4 * clamp(d / b.r, 0, 1);
          this.hitEnemy(e, b.bugs * f, (dx / d) * 7, (dz / d) * 7);
        }
      }
      if (b.hurt > 0 && Math.hypot(this.p.x - b.x, this.p.z - b.z) < b.r + PLAYER_R * 0.5) this.hurtPlayer(b.hurt);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  /** 0 march, 1 wind-up, 2 radial bursts, 3 aimed fan, 4 call the brood */
  private updateQueen(e: Enemy, dt: number, d: number, look: number, speed: number) {
    const tier = this.level / 5;
    e.modeT -= dt;
    if (e.mode === 0) {
      if (e.modeT <= 0) {
        e.mode = 1;
        e.modeT = 0.7;
        this.fx.ring(e.x, e.z, 5, 0xffc62e, 0.7);
      }
    } else if (e.mode === 1) {
      if (e.modeT <= 0) {
        e.mode = d > 13 ? 3 : 2 + Math.floor(Math.random() * 3);
        e.modeT = 1.5;
        e.fireT = 0;
      }
    } else {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        if (e.mode === 2) {
          e.fireT = 0.7;
          const n = Math.min(24, 11 + Math.round(tier * 3));
          const off = Math.random() * 6;
          for (let i = 0; i < n; i++) this.spitAt(e, off + (i / n) * Math.PI * 2, speed * 0.72, 0.8);
        } else if (e.mode === 3) {
          e.fireT = 0.42;
          for (const f of [-0.3, 0, 0.3]) this.spitAt(e, look + f, speed * 1.1, 0.8);
        } else {
          e.fireT = 9;
          for (let i = 0; i < 2 + Math.min(3, tier); i++) {
            const a = Math.random() * 6.28;
            const lim = this.world.arena - 2;
            const x = clamp(e.x + Math.sin(a) * 3.4, -lim, lim);
            const z = clamp(e.z + Math.cos(a) * 3.4, -lim, lim);
            this.addEnemy("scuttler", x, z);
            this.total++;
            this.fx.burst(x, 0.2, z, [0x8d5f3f, 0x64402a], 8, 5, 0.26);
          }
        }
      }
      if (e.modeT <= 0) {
        e.mode = 0;
        e.modeT = Math.max(1.2, 2.8 - tier * 0.4);
      }
    }
  }

  private spitAt(e: Enemy, a: number, speed: number, size: number, web = false) {
    if (this.spits.length >= MAX_SHOTS) return;
    const plan = levelPlan(this.level);
    this.spits.push({
      x: e.x + Math.sin(a) * e.r * 1.3, z: e.z + Math.cos(a) * e.r * 1.3,
      vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, life: 4, damage: (web ? 5 : 9) * plan.damage, size, web,
    });
    this.sfx.spit();
  }

  private hitEnemy(e: Enemy, damage: number, kx: number, kz: number) {
    e.hp -= damage;
    e.flash = 0.07;
    const m = 1 / (e.r * e.r * 1.2);
    e.vx += kx * m;
    e.vz += kz * m;
    if (e.hp > 0) {
      this.sfx.hit();
      return;
    }
    e.dead = true;
    const s = ENEMIES[e.kind];
    const queen = s.weight === 0;
    this.kills++;
    this.combo++;
    this.comboT = COMBO_TIME;
    const mult = this.multiplier();
    this.bestCombo = Math.max(this.bestCombo, mult);
    const gain = s.score * mult;
    this.addScore(gain);
    this.v.set(e.x, 1.4, e.z).project(this.camera);
    if (Math.abs(this.v.x) < 1 && Math.abs(this.v.y) < 1) {
      this.overlay.pop(`+${gain}`, ((this.v.x + 1) / 2) * this.w, ((1 - this.v.y) / 2) * this.h, gain >= 400);
    }
    const big = e.r > 1.2;
    this.fx.burst(e.x, 0.8, e.z, s.colors, queen ? 90 : big ? 34 : 16, queen ? 15 : big ? 10 : 7.5, big ? 0.42 : 0.28);
    this.fx.ring(e.x, e.z, queen ? 9 : big ? 4.4 : 2.6, 0xffffff, queen ? 0.8 : 0.35);
    this.sfx.pop(big);
    this.addShake(queen ? 1 : big ? 0.45 : 0.14);
    if (queen) this.slow = 0.7;
    setFlash(e.model, false);
    this.corpses.push({ model: e.model, t: 0, vx: kx * 0.45, vz: kz * 0.45, vy: 8, spin: 7 + Math.random() * 5 });

    if (e.kind === "fizzer") this.blast(e.x, e.z, 3.4, e.damage * 0.7, 60, 0xff6a1a);

    const roll = Math.random();
    const hurt = this.p.hp < this.p.maxHp * 0.99;
    if (queen || (hurt && roll < 0.085)) this.dropPickup("repair", e.x, e.z);
    else if (roll > 0.955) this.dropPickup("scatter", e.x, e.z);
  }

  private addScore(n: number) {
    this.score += n;
  }

  private poseEnemy(e: Enemy, dt: number) {
    const { root, body, legsA, legsB, wings, scale } = e.model;
    setFlash(e.model, e.flash > 0 || (e.kind === "fizzer" && e.mode === 1 && Math.sin(this.time * 45) > 0));
    const rise = clamp(e.emerge / 0.7, 0, 1);
    const sp = Math.hypot(e.vx, e.vz);
    let y = -rise * rise * 2.2 * scale;
    let pitch = -rise * 0.7;
    if (e.kind === "wasp") {
      const want = e.mode === 1 ? 2.0 : e.mode === 2 ? 0.8 : 1.4;
      e.y += (want - e.y) * damp(9, dt);
      y += e.y + Math.sin(e.t * 5) * 0.12;
      pitch += e.mode === 1 ? -0.5 : e.mode === 2 ? 0.35 : 0;
      if (wings) {
        const f = Math.sin(this.time * 75) * 0.6;
        wings[0].rotation.z = f + 0.2;
        wings[1].rotation.set(0, Math.PI, f + 0.2);
      }
    }
    if (e.kind === "hopper") {
      y += e.y;
      pitch += e.y > 0 ? (e.modeT - 0.5) * 0.9 : 0;
    }
    if (e.kind === "mole") {
      e.y += ((e.hidden ? -4.6 : 0) - e.y) * damp(11, dt);
      y += e.y;
      root.visible = e.y > -4.2;
    }
    root.position.set(e.x, y, e.z);
    root.rotation.set(pitch, e.angle, 0, "YXZ");
    const windup = (e.kind === "stag" || e.kind === "queen" || e.kind === "fizzer") && e.mode === 1;
    root.position.x += windup ? Math.sin(this.time * 60) * 0.07 : 0;
    root.scale.setScalar(scale * (e.flash > 0 ? 1.07 : 1) * (windup ? 1.06 : 1));
    if (legsA && legsB) {
      const step = this.time * (5 + sp * 1.5) + e.spinDir;
      const amp = sp > 0.4 ? 0.3 : 0.05;
      legsA.rotation.y = Math.sin(step) * amp;
      legsB.rotation.y = -Math.sin(step) * amp;
      legsA.position.y = Math.max(0, Math.cos(step)) * 0.12;
      legsB.position.y = Math.max(0, -Math.cos(step)) * 0.12;
      body.position.y = Math.abs(Math.sin(step)) * 0.05;
    }
  }

  private updateCorpses(dt: number) {
    this.corpses = this.corpses.filter((c) => {
      c.t += dt;
      if (c.t > 0.6) {
        this.scene.remove(c.model.root);
        return false;
      }
      c.vy -= 24 * dt;
      const r = c.model.root;
      r.position.x += c.vx * dt;
      r.position.z += c.vz * dt;
      r.position.y = Math.max(0.2, r.position.y + c.vy * dt);
      r.rotation.x -= c.spin * dt;
      r.scale.setScalar(c.model.scale * Math.max(0.01, 1 - (c.t / 0.6) ** 2));
      return true;
    });
  }

  /* ----------------------------------------------- shots and pickups --- */

  private inSolid(x: number, z: number, pad: number) {
    return (
      Math.abs(x) > this.world.arena + 1.2 || Math.abs(z) > this.world.arena + 1.2 ||
      this.world.colliders.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2)
    );
  }

  private updateShells(dt: number) {
    this.shells = this.shells.filter((s) => {
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.life -= dt;
      const { splash, slow } = this.spec;
      if (s.life <= 0) {
        if (splash) this.blast(s.x, s.z, splash, 0, s.damage, 0xffa04a);
        return false;
      }
      if (this.inSolid(s.x, s.z, -0.1)) {
        if (splash) this.blast(s.x, s.z, splash, 0, s.damage, 0xffa04a);
        this.fx.burst(s.x, 0.9, s.z, [0xfff08a, 0xcfd5da], 3, 4, 0.14);
        return false;
      }
      for (const e of this.enemies) {
        if (e.dead || e.hidden || e.emerge > 0.35 || s.hit.includes(e)) continue;
        const reach = e.r + 0.25 * this.spec.shellSize;
        if ((s.x - e.x) ** 2 + (s.z - e.z) ** 2 < reach * reach) {
          this.fx.burst(s.x, 0.9, s.z, [0xfff08a, ENEMIES[e.kind].colors[0]], 3, 4.5, 0.15);
          if (splash) this.blast(s.x, s.z, splash, 0, s.damage, 0xffa04a);
          else {
            e.slow = Math.max(e.slow, slow);
            const push = slow ? 0.07 : 0.13;
            this.hitEnemy(e, s.damage, s.vx * push, s.vz * push);
          }
          s.hit.push(e);
          if (s.pierce-- <= 0) return false;
        }
      }
      return true;
    });
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  private updateSpits(dt: number) {
    const p = this.p;
    this.spits = this.spits.filter((s) => {
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.life -= dt;
      if (s.life <= 0) return false;
      if (this.inSolid(s.x, s.z, 0)) {
        this.fx.burst(s.x, 0.8, s.z, [0xff3fa8], 3, 3, 0.16);
        return false;
      }
      if (!p.dead && p.boostT <= 0 && Math.hypot(s.x - p.x, s.z - p.z) < PLAYER_R + 0.18) {
        if (s.web && p.safe <= 0) {
          p.web = 1.7;
          this.overlay.pop("Webbed!", this.w / 2, this.h * 0.4);
        }
        this.hurtPlayer(s.damage);
        this.fx.burst(s.x, 0.9, s.z, [s.web ? 0xffffff : 0xff3fa8], 6, 5, 0.2);
        return false;
      }
      return true;
    });
  }

  private dropPickup(kind: Pickup["kind"], x: number, z: number) {
    const mesh = buildPickup(kind);
    this.scene.add(mesh);
    this.pickups.push({ kind, mesh, x: clamp(x, 1.5 - this.world.arena, this.world.arena - 1.5), z: clamp(z, 1.5 - this.world.arena, this.world.arena - 1.5), life: 15 });
  }

  private updatePickups(dt: number) {
    const p = this.p;
    this.pickups = this.pickups.filter((k) => {
      k.life -= dt;
      const dx = p.x - k.x;
      const dz = p.z - k.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const reach = this.clearT > 0 ? 60 : 4;
      if (d < reach && !p.dead) {
        k.x += (dx / d) * 14 * dt;
        k.z += (dz / d) * 14 * dt;
      }
      k.mesh.position.set(k.x, 0.95 + Math.sin(this.time * 3.5) * 0.15, k.z);
      k.mesh.rotation.y = this.time * 2;
      k.mesh.visible = k.life > 3 || Math.sin(this.time * 18) > -0.2;
      const got = d < 1.5 && !p.dead;
      if (got) {
        if (k.kind === "repair") p.hp = Math.min(p.maxHp, p.hp + 25);
        else p.scatter = 8;
        this.fx.ring(k.x, k.z, 2.6, k.kind === "repair" ? 0xffffff : 0xffd23f);
        this.v.set(k.x, 1.6, k.z).project(this.camera);
        this.overlay.pop(k.kind === "repair" ? "+25 hull" : "Scatter shot", ((this.v.x + 1) / 2) * this.w, ((1 - this.v.y) / 2) * this.h);
        this.sfx.pickup();
        this.emit();
      }
      if (got || k.life <= 0) {
        this.scene.remove(k.mesh);
        return false;
      }
      return true;
    });
  }

  private drawShots() {
    const o = this.o;
    this.shells.forEach((s, i) => {
      o.position.set(s.x, 1.05, s.z);
      o.rotation.set(0, Math.atan2(s.vx, s.vz), 0);
      o.scale.setScalar(this.spec.shellSize * (1 + this.stacks.damage * 0.1));
      o.updateMatrix();
      this.shellMesh.setMatrixAt(i, o.matrix);
    });
    (this.shellMesh.material as THREE.MeshBasicMaterial).color.set(this.spec.shellColor);
    this.shellMesh.count = this.shells.length;
    this.shellMesh.instanceMatrix.needsUpdate = true;
    this.spits.forEach((s, i) => {
      o.position.set(s.x, 0.9, s.z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(s.size * (1 + Math.sin(this.time * 20 + i) * 0.12));
      o.updateMatrix();
      this.spitMesh.setMatrixAt(i, o.matrix);
      this.spitMesh.setColorAt(i, this.tint.set(s.web ? 0xffffff : 0xff3fa8));
    });
    if (this.spitMesh.instanceColor) this.spitMesh.instanceColor.needsUpdate = true;
    this.spitMesh.count = this.spits.length;
    this.spitMesh.instanceMatrix.needsUpdate = true;
    this.bombs.forEach((b, i) => {
      const k = b.t / b.dur;
      o.position.set(b.x0 + (b.x1 - b.x0) * k, 1.6 * (1 - k) + 0.3 + Math.sin(k * Math.PI) * b.high, b.z0 + (b.z1 - b.z0) * k);
      o.rotation.set(k * 9, k * 5, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      this.bombMesh.setMatrixAt(i, o.matrix);
    });
    this.bombMesh.count = Math.min(MAX_SHOTS, this.bombs.length);
    this.bombMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------------------------------------------------- camera --- */

  private addShake(n: number) {
    if (!this.calm) this.shake = Math.min(1, this.shake + n);
  }

  private updateCamera(dt: number) {
    const p = this.p;
    const portrait = this.w < this.h;
    if (this.phase === "menu") {
      const a = Math.sin(this.time * 0.12) * 0.5 + 0.25;
      const d = portrait ? 15 : 10.5;
      this.camPos.set(p.x + Math.sin(a) * d, portrait ? 6.5 : 4.4, p.z + Math.cos(a) * d);
      // Slide the tank out from behind the title.
      const side = portrait ? 0 : -clamp(this.w / this.h, 1, 2) * 1.75;
      this.camLook.set(p.x + Math.cos(a) * side, portrait ? -2.2 : 1.3, p.z - Math.sin(a) * side);
    } else {
      // Bigger grounds pull the camera back a little.
      const size = this.world.arena;
      const wide = 1 + clamp((size - 15) * 0.008, 0, 0.16);
      const f = (portrait ? 1.36 : this.w / this.h < 1.3 ? 1.15 : 1) * wide;
      const lead = this.phase === "playing" && !p.dead ? 1.6 : 0;
      // Stop short of the fence so corners show the garden, not hedge.
      const maxX = Math.max(2, size - clamp((5.6 * this.w) / this.h, 5, 9.5) * wide + (this.isTouch ? 2 : 0));
      const tx = clamp(p.x * 0.94 + Math.sin(p.aim) * lead, -maxX, maxX);
      const tz = clamp(p.z * 0.94 + Math.cos(p.aim) * lead, 7 - size, size - 6);
      const k = damp(5, dt);
      this.camLook.lerp(this.v.set(tx, 0.4, tz), k);
      this.camPos.lerp(this.v.set(tx * 0.97, 15.5 * f, tz + 13 * f), k);
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 0.7;
    this.camera.position.copy(this.camPos);
    this.camera.position.x += (Math.random() - 0.5) * s;
    this.camera.position.y += (Math.random() - 0.5) * s;
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();
  }

  private drawArrows() {
    if (this.phase !== "playing" && this.phase !== "paused") return this.overlay.hideArrows(0);
    const p = this.p;
    const off: { d: number; e: Enemy; x: number; y: number }[] = [];
    for (const e of this.enemies) {
      if (e.hidden) continue;
      this.v.set(e.x, 0.6, e.z).project(this.camera);
      const behind = this.v.z > 1;
      const x = behind ? -this.v.x : this.v.x;
      const y = behind ? -1.2 : this.v.y;
      if (!behind && Math.abs(x) < 1.02 && Math.abs(y) < 1.02) continue;
      off.push({ d: Math.hypot(e.x - p.x, e.z - p.z), e, x, y });
    }
    off.sort((a, b) => a.d - b.d);
    const n = Math.min(6, off.length);
    for (let i = 0; i < n; i++) {
      const { x, y, e } = off[i];
      const m = Math.max(Math.abs(x), Math.abs(y));
      const px = clamp(((x / m + 1) / 2) * this.w, 24, this.w - 24);
      const py = clamp(((1 - y / m) / 2) * this.h, 24, this.h - 24);
      const color = `#${new THREE.Color(ENEMIES[e.kind].colors[0]).getHexString()}`;
      this.overlay.arrow(i, px, py, Math.atan2(-y * this.h, x * this.w), color);
    }
    this.overlay.hideArrows(n);
  }

  /** Minimap: the plot itself gets bigger inside the frame as the ground grows. */
  private drawMap(dt: number) {
    const cv = this.map;
    if (!cv || (this.mapT -= dt) > 0) return;
    this.mapT = 0.05;
    const g = cv.getContext("2d")!;
    const size = cv.width;
    const half = this.world.arena + 1.2;
    const k = ((size / 2) * (0.56 + 0.4 * clamp(half / 42, 0, 1))) / half;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.setTransform(k, 0, 0, k, size / 2, size / 2);
    g.fillStyle = this.world.groundColor;
    g.fillRect(-half, -half, half * 2, half * 2);
    const dot = (x: number, z: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, z, r, 0, 7);
      g.fill();
    };
    for (const c of this.world.colliders) dot(c.x, c.z, c.r, "rgba(16,35,27,0.35)");
    const px = 1 / k;
    for (const q of this.pickups) dot(q.x, q.z, 7 * px, "#ffffff");
    for (const e of this.enemies) {
      const r = Math.max(e.r, 7 * px);
      dot(e.x, e.z, r + 2.5 * px, "#10231b");
      dot(e.x, e.z, r, `#${this.tint.set(ENEMIES[e.kind].colors[0]).getHexString()}`);
    }
    const p = this.p;
    if (p.dead) return;
    g.translate(p.x, p.z);
    g.rotate(-p.aim);
    g.scale(px * 1.5, px * 1.5);
    g.beginPath();
    g.moveTo(0, 13);
    g.lineTo(8.5, -8);
    g.lineTo(0, -4);
    g.lineTo(-8.5, -8);
    g.closePath();
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#10231b";
    g.lineWidth = 3.5;
    g.stroke();
    g.fill();
  }
}
