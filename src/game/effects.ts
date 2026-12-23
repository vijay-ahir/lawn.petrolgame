import * as THREE from "three";

interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number; life: number; max: number; spin: number; gravity: number;
}

const MAX_BITS = 420;

/** Pooled debris chunks and expanding ground rings. */
export class Effects {
  private bits: Bit[] = [];
  private bitMesh: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; max: number; size: number }[] = [];
  private marks: { group: THREE.Group; fill: THREE.Mesh; t: number; max: number }[] = [];
  private colors: THREE.Color[] = [];
  private o = new THREE.Object3D();
  private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.bitMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      MAX_BITS,
    );
    this.bitMesh.setColorAt(0, this.c.set(0xffffff));
    this.bitMesh.count = 0;
    this.bitMesh.frustumCulled = false;
    scene.add(this.bitMesh);

    const geo = new THREE.RingGeometry(0.78, 1, 40);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      );
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, t: 1, max: 1, size: 1 });
    }

    // Danger circles: a rim with a disc that fills up until impact.
    const rim = new THREE.RingGeometry(0.9, 1, 40);
    const disc = new THREE.CircleGeometry(0.9, 40);
    rim.rotateX(-Math.PI / 2);
    disc.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xff2d3d, toneMapped: false, transparent: true, depthWrite: false });
    const discMat = new THREE.MeshBasicMaterial({ color: 0xff2d3d, toneMapped: false, transparent: true, opacity: 0.38, depthWrite: false });
    for (let i = 0; i < 24; i++) {
      const group = new THREE.Group();
      const fill = new THREE.Mesh(disc, discMat);
      group.add(new THREE.Mesh(rim, rimMat), fill);
      group.visible = false;
      scene.add(group);
      this.marks.push({ group, fill, t: 1, max: 1 });
    }
  }

  burst(x: number, y: number, z: number, colors: number[], n: number, speed: number, size: number, gravity = 18) {
    for (let i = 0; i < n && this.bits.length < MAX_BITS; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.75);
      const life = 0.35 + Math.random() * 0.45;
      this.bits.push({
        x, y, z,
        vx: Math.cos(a) * s,
        vy: speed * (0.3 + Math.random() * 0.8),
        vz: Math.sin(a) * s,
        size: size * (0.5 + Math.random() * 0.8),
        life, max: life, spin: Math.random() * 6, gravity,
      });
      this.colors.push(new THREE.Color(colors[i % colors.length]));
    }
  }

  ring(x: number, z: number, size: number, color: number, dur = 0.4) {
    const r = this.rings.find((q) => q.t >= q.max);
    if (!r) return;
    r.t = 0;
    r.max = dur;
    r.size = size;
    r.mesh.material.color.set(color);
    r.mesh.position.set(x, 0.12, z);
    r.mesh.visible = true;
  }

  /** Warns that something will land here in `dur` seconds. */
  mark(x: number, z: number, r: number, dur: number) {
    const m = this.marks.find((q) => !q.group.visible);
    if (!m) return;
    m.t = 0;
    m.max = dur;
    m.group.position.set(x, 0.1, z);
    m.group.scale.setScalar(r);
    m.fill.scale.setScalar(0.01);
    m.group.visible = true;
  }

  clearMarks() {
    for (const m of this.marks) m.group.visible = false;
  }

  /** Marks run on game time so slow motion and pausing affect them. */
  updateMarks(dt: number) {
    for (const m of this.marks) {
      if (!m.group.visible) continue;
      m.t += dt;
      m.fill.scale.setScalar(Math.max(0.01, Math.min(1, m.t / m.max)));
      if (m.t >= m.max) m.group.visible = false;
    }
  }

  clear() {
    this.bits.length = this.colors.length = 0;
    this.clearMarks();
  }

  update(dt: number) {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.life -= dt;
      if (b.life <= 0) {
        // Swap-remove keeps both arrays aligned.
        const last = this.bits.length - 1;
        this.bits[i] = this.bits[last];
        this.colors[i] = this.colors[last];
        this.bits.pop();
        this.colors.pop();
        continue;
      }
      b.vy -= b.gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < 0.08) {
        b.y = 0.08;
        b.vy *= -0.4;
        b.vx *= 0.7;
        b.vz *= 0.7;
      }
    }
    this.bits.forEach((b, i) => {
      this.o.position.set(b.x, b.y, b.z);
      this.o.rotation.set(b.spin + b.life * 9, b.spin * 2, b.life * 7);
      this.o.scale.setScalar(Math.max(0.001, b.size * Math.min(1, (b.life / b.max) * 1.6)));
      this.o.updateMatrix();
      this.bitMesh.setMatrixAt(i, this.o.matrix);
      this.bitMesh.setColorAt(i, this.colors[i]);
    });
    this.bitMesh.count = this.bits.length;
    this.bitMesh.instanceMatrix.needsUpdate = true;
    if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = r.t / r.max;
      if (k >= 1) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.scale.setScalar(r.size * (0.2 + 0.8 * (1 - (1 - k) ** 3)));
      r.mesh.material.opacity = (1 - k) * 0.8;
    }
  }
}

/** DOM layer for score pops, off-screen arrows and the hurt flash. */
export class Overlay {
  private pops: HTMLSpanElement[] = [];
  private arrows: HTMLDivElement[] = [];
  private flash: HTMLDivElement;
  private curtain: HTMLDivElement;
  private next = 0;

  constructor(private host: HTMLElement) {
    this.flash = document.createElement("div");
    this.flash.className = "hurt-flash";
    this.curtain = document.createElement("div");
    this.curtain.className = "curtain";
    host.append(this.flash, this.curtain);
    for (let i = 0; i < 16; i++) {
      const s = document.createElement("span");
      s.className = "score-pop";
      host.append(s);
      this.pops.push(s);
    }
    for (let i = 0; i < 6; i++) {
      const d = document.createElement("div");
      d.className = "threat-arrow";
      d.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 3 22 12 4 21 9 12Z" fill="currentColor" stroke="#10231b" stroke-width="2.5" stroke-linejoin="round"/></svg>';
      host.append(d);
      this.arrows.push(d);
    }
  }

  pop(text: string, x: number, y: number, big = false) {
    const s = this.pops[this.next++ % this.pops.length];
    s.textContent = text;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.fontSize = big ? "30px" : "18px";
    s.animate(
      [
        { opacity: 1, transform: "translate(-50%,-50%) scale(.6)" },
        { opacity: 1, transform: "translate(-50%,-110%) scale(1.1)", offset: 0.25 },
        { opacity: 0, transform: "translate(-50%,-220%) scale(1)" },
      ],
      { duration: big ? 1100 : 750, easing: "ease-out" },
    );
  }

  /** 0 = open, 1 = fully covered */
  cover(k: number) {
    this.curtain.style.visibility = k > 0 ? "visible" : "hidden";
    this.curtain.style.clipPath = `circle(${(k * 75).toFixed(2)}% at 50% 50%)`;
  }

  hurt() {
    this.flash.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 380, easing: "ease-out" });
  }

  arrow(i: number, x: number, y: number, angle: number, color: string) {
    const a = this.arrows[i];
    if (!a) return;
    a.style.opacity = "1";
    a.style.color = color;
    a.style.transform = `translate(${x - 13}px,${y - 13}px) rotate(${angle}rad)`;
  }

  hideArrows(from: number) {
    for (let i = from; i < this.arrows.length; i++) this.arrows[i].style.opacity = "0";
  }

  dispose() {
    this.host.replaceChildren();
  }
}
