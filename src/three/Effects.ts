import * as THREE from 'three';

const MAX = 500;

export interface BurstOpts {
  count: number;
  color: number;
  speed?: number;
  /** Extra upward kick added to every particle. */
  up?: number;
  life?: number;
  size?: number;
}

/**
 * Little clay crumbs and paper scraps in one draw call. Each bit keeps its
 * colour and shrinks away at the end of its life (nothing glows on this set). Particles live in world space and
 * are carried toward the camera with the scrolling road, like everything else.
 */
export class Sparks {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private next = 0;
  private tmp = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geom.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geom.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: bitTexture(),
      vertexColors: true,
      alphaTest: 0.5,
      fog: false,
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    };
    this.points = new THREE.Points(geom, mat);
    this.points.frustumCulled = false;
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -100; // park dead particles out of view
    scene.add(this.points);
  }

  burst(at: THREE.Vector3, o: BurstOpts): void {
    const speed = o.speed ?? 5;
    const life = o.life ?? 0.6;
    this.tmp.setHex(o.color);
    for (let n = 0; n < o.count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const s = speed * (0.4 + Math.random() * 0.6);
      this.pos[i * 3] = at.x;
      this.pos[i * 3 + 1] = at.y;
      this.pos[i * 3 + 2] = at.z;
      this.vel[i * 3] = Math.sin(phi) * Math.cos(theta) * s;
      this.vel[i * 3 + 1] = Math.abs(Math.cos(phi)) * s * 0.8 + (o.up ?? 2);
      this.vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * s;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.4);
      // Slight per-bit shade so a burst doesn't look like identical dots
      const shade = 0.8 + Math.random() * 0.25;
      this.col[i * 3] = this.tmp.r * shade;
      this.col[i * 3 + 1] = this.tmp.g * shade;
      this.col[i * 3 + 2] = this.tmp.b * shade;
      this.size[i] = 0.6 + Math.random() * 0.6;
    }
  }

  /** dt in seconds; scrollDz is how far the world moved toward the camera this frame. */
  update(dt: number, scrollDz: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -100;
        this.size[i] = 0;
        continue;
      }
      this.vel[j + 1] -= 14 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] = Math.max(0.05, this.pos[j + 1] + this.vel[j + 1] * dt);
      this.pos[j + 2] += this.vel[j + 2] * dt + scrollDz;
      // Shrink away over the last third of its life
      const k = this.life[i] / this.maxLife[i];
      if (k < 0.33) this.size[i] *= Math.pow(0.02, dt / (this.maxLife[i] * 0.33));
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.size.fill(0);
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -100;
  }
}

/** An irregular torn-scrap shape, cut out with alphaTest. */
function bitTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  const pts = [[6, 9], [15, 3], [26, 7], [29, 18], [22, 28], [11, 27], [3, 19]];
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
  // Soft shading so it reads as a lump rather than a flat chip
  const g = ctx.createRadialGradient(12, 10, 2, 16, 16, 18);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
