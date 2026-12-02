import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clay, fibreTexture } from './Clay';

// The world is dressed as a tabletop stop-motion set: a felt road with painted
// dashes, corrugated-cardboard curbs, felt grass with pom-pom bushes and clay
// trees, and a painted backdrop standing in for the sky and mountains.

export const LANE_SPACING = 2.0;
export const LANE_X = [-LANE_SPACING, 0, LANE_SPACING];
const ROAD_WIDTH = LANE_SPACING * 3 + 1.2; // three lanes plus a margin on each side
const ROAD_LENGTH = 260;
const TEX_LENGTH = 12; // world units covered by one repeat of the road texture
const PROP_SPAN = 230; // props recycle over this stretch of road
const CURB_WIDTH = 0.42;
const CURB_HEIGHT = 0.26;
const FLUTE = 0.5; // world units per corrugation tile
const CURB_TOP_TILE = 4;
/** The parts of the set that change between games: the painted backdrop and its lighting mood. */
export interface SetLook {
  /** Painted backdrop image (21:9), relative to the page. */
  backdrop: string;
  /** Top-of-painting colour, continued on the "studio wall" above and beside it. */
  sky: number;
  /** Bottom-of-painting colour; distant ground fades into it. */
  haze: number;
  /** How far up the painting (0..1 from its bottom edge) the set's ground meets it. */
  horizon: number;
  /** Painting height in world units; smaller shows more of the wall-colour sky above it. */
  height: number;
  /** Sky fill and key lamp colours. */
  fill: number;
  key: number;
}

/** Breakout Bolt: mountains and green hills in daylight. */
export const MOUNTAIN_SET: SetLook = {
  backdrop: 'characters/Backdrop.jpg', sky: 0x6592c5, haze: 0x72875d, horizon: 0.2, height: 150, fill: 0xd4e0ff, key: 0xffdcae,
};

function roadTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = fibreTexture('#343133', [[74, 69, 73], [22, 20, 22], [58, 53, 58]], size, 26000, 3.5);
  const ctx = c.getContext('2d')!;
  const px = (x: number) => ((x + ROAD_WIDTH / 2) / ROAD_WIDTH) * size;
  // Hand-painted lane dashes (two per repeat): built from wobbly brush dabs so
  // the edges are uneven and a little felt shows through
  for (const x of [-LANE_SPACING / 2, LANE_SPACING / 2]) {
    for (let y0 = 0; y0 < size; y0 += size / 2) {
      const top = y0 + 34;
      const len = size / 4 - 8;
      for (let i = 0; i < 90; i++) {
        const y = top + Math.random() * len;
        const w = 7 + Math.random() * 4;
        ctx.fillStyle = `rgba(${196 + Math.random() * 20},${186 + Math.random() * 20},${160 + Math.random() * 20},${0.3 + Math.random() * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(px(x) + (Math.random() - 0.5) * 3, y, w / 2, 6 + Math.random() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, ROAD_LENGTH / TEX_LENGTH);
  tex.anisotropy = 8;
  return tex;
}

function grassTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = fibreTexture('#5f7a40', [[120, 150, 74], [52, 84, 40], [98, 126, 58], [74, 104, 46]], size, 16000, 4);
  const ctx = c.getContext('2d')!;
  // Needle-felted blotches so forward motion reads clearly
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = 14 + Math.random() * 26;
    const light = Math.random() < 0.5;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, light ? 'rgba(170,190,100,0.3)' : 'rgba(36,66,32,0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 26);
  tex.anisotropy = 4;
  return tex;
}

/** Cut edge of corrugated cardboard: two liners with the wavy flute between them. */
function fluteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6e5334';
  ctx.fillRect(0, 0, 64, 32);
  ctx.strokeStyle = '#d2a970';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = -2; x <= 66; x++) {
    const y = 16 + Math.sin((x / 64) * Math.PI * 2) * 9;
    if (x === -2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#c79d63';
  ctx.fillRect(0, 0, 64, 5);
  ctx.fillRect(0, 27, 64, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(ROAD_LENGTH / FLUTE, 1);
  tex.anisotropy = 8;
  return tex;
}

function cardboardTexture(): THREE.CanvasTexture {
  const c = fibreTexture('#c39a60', [[226, 190, 134], [150, 112, 66], [200, 160, 104]], 128, 1600, 12);
  const ctx = c.getContext('2d')!;
  // Faint flute ridges showing through the top liner
  ctx.fillStyle = 'rgba(110,78,40,0.16)';
  for (let y = 0; y < 128; y += 16) ctx.fillRect(0, y, 128, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, ROAD_LENGTH / CURB_TOP_TILE);
  tex.anisotropy = 4;
  return tex;
}

/** Painted scenery flat, curved around the far end of the set. It follows the camera. */
function backdrop(look: SetLook): THREE.Group {
  const g = new THREE.Group();
  // Flat "studio wall" colour above and beside the painting, matched to its sky
  const wall = new THREE.Mesh(
    new THREE.SphereGeometry(420, 16, 8),
    new THREE.MeshBasicMaterial({ color: look.sky, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  wall.renderOrder = -2;
  g.add(wall);

  const tex = new THREE.TextureLoader().load(look.backdrop);
  tex.colorSpace = THREE.SRGBColorSpace;
  const R = 220, H = look.height, half = (H * (2688 / 1152)) / R / 2;
  const painting = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, H, 48, 1, true, Math.PI - half, half * 2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  // The set's ground meets the painting part-way up its foreground
  painting.position.y = H / 2 - H * look.horizon;
  painting.renderOrder = -1;
  g.add(painting);
  return g;
}

const cache = new Map<string, THREE.BufferGeometry>();
function geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
}

/** Lumpy ball of wool: a sphere with its surface pushed in and out. */
function pomPomGeometry(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 5.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) * Math.sin(v.z * 4.7 + seed * 3);
    v.multiplyScalar(1 + n * 0.16 + Math.sin(v.x * 17 + v.y * 13 + v.z * 19 + seed) * 0.035);
    pos.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const GREENS = [0x4f7f36, 0x5d9440, 0x3f6e33, 0x6fa048];

function bush(): THREE.Object3D {
  const g = new THREE.Group();
  const n = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(Math.random() * 3);
    const ball = new THREE.Mesh(geom(`pom${k}`, () => pomPomGeometry(k * 1.7)), clay(GREENS[Math.floor(Math.random() * GREENS.length)]));
    const r = 0.55 + Math.random() * 0.55;
    ball.scale.setScalar(r);
    ball.position.set(i === 0 ? 0 : (Math.random() - 0.5) * 1.6, r * 0.7, i === 0 ? 0 : (Math.random() - 0.5) * 1.2);
    ball.rotation.y = Math.random() * 6;
    ball.castShadow = true;
    g.add(ball);
  }
  return g;
}

/** Clay pine: stacked cones on a toothpick trunk, each tier slightly askew. */
function tree(): THREE.Object3D {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(geom('trunk', () => new THREE.CylinderGeometry(0.16, 0.22, 1.4, 8)), clay(0x7a5330));
  trunk.position.y = 0.7;
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = clay([0x2f6b38, 0x3a7a34, 0x285c32][Math.floor(Math.random() * 3)]);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(geom(`cone${i}`, () => new THREE.ConeGeometry(1.25 - i * 0.3, 1.5, 12, 3)), leaf);
    cone.position.set((Math.random() - 0.5) * 0.12, 1.7 + i * 0.75, (Math.random() - 0.5) * 0.12);
    cone.rotation.set((Math.random() - 0.5) * 0.12, Math.random() * 6, (Math.random() - 0.5) * 0.12);
    cone.castShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(0.9 + Math.random() * 0.8);
  return g;
}

/** Lolly-stick fence: two flat sticks pushed into the felt with a rail across. */
function fencePost(): THREE.Object3D {
  const g = new THREE.Group();
  const wood = clay(0xd8b784);
  for (const z of [-1.4, 1.4]) {
    const post = new THREE.Mesh(geom('stick', () => new THREE.BoxGeometry(0.07, 1.15, 0.24)), wood);
    post.position.set(0, 0.55, z);
    post.rotation.x = (Math.random() - 0.5) * 0.12;
    post.castShadow = true;
    g.add(post);
  }
  for (const y of [0.45, 0.85]) {
    const rail = new THREE.Mesh(geom('rail', () => new THREE.BoxGeometry(0.06, 0.2, 5.6)), wood);
    rail.position.set(0.07, y, 0);
    rail.castShadow = true;
    g.add(rail);
  }
  return g;
}

export class World {
  readonly scene = new THREE.Scene();
  private backdrop: THREE.Group;
  private roadTex = roadTexture();
  private grassTex = grassTexture();
  private curbTop = cardboardTexture();
  /** Inner faces of the two curbs; their UVs run in opposite directions. */
  private fluteFwd = fluteTexture();
  private fluteBack = fluteTexture();
  private props: THREE.Object3D[] = [];
  private key!: THREE.DirectionalLight;

  constructor(renderer: THREE.WebGLRenderer, look: SetLook = MOUNTAIN_SET) {
    const scene = this.scene;
    this.backdrop = backdrop(look);
    scene.fog = new THREE.Fog(look.haze, 38, 150);
    scene.add(this.backdrop);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Environment map gives Bolt's foil something to reflect
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;

    // Tabletop lighting: one warm key lamp from the front-left, soft cool fill
    scene.add(new THREE.HemisphereLight(look.fill, 0x8a9468, 2.0));
    const key = new THREE.DirectionalLight(look.key, 2.5);
    key.position.set(-8, 13, 7);
    key.target.position.set(0, 0, -14);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera;
    sc.left = -17; sc.right = 17; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 60;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.04;
    scene.add(key, key.target);
    this.key = key;

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH),
      new THREE.MeshLambertMaterial({ map: this.roadTex })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, -ROAD_LENGTH / 2 + 20);
    road.receiveShadow = true;
    scene.add(road);

    // Corrugated-cardboard curbs
    const top = new THREE.MeshLambertMaterial({ map: this.curbTop });
    const plain = new THREE.MeshLambertMaterial({ color: 0xb48a54 });
    const fwd = new THREE.MeshLambertMaterial({ map: this.fluteFwd });
    const back = new THREE.MeshLambertMaterial({ map: this.fluteBack });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(CURB_WIDTH, CURB_HEIGHT, ROAD_LENGTH),
        [fwd, back, top, plain, plain, plain] // +x, -x, +y, -y, +z, -z
      );
      curb.position.set(side * (ROAD_WIDTH / 2 + CURB_WIDTH / 2), CURB_HEIGHT / 2, -ROAD_LENGTH / 2 + 20);
      curb.castShadow = true;
      curb.receiveShadow = true;
      scene.add(curb);
    }

    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(240, ROAD_LENGTH + 60),
      new THREE.MeshLambertMaterial({ map: this.grassTex })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, 0, -ROAD_LENGTH / 2);
    grass.receiveShadow = true;
    scene.add(grass);

    // Recycled roadside props
    for (let i = 0; i < 46; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 15 - (i / 46) * PROP_SPAN;
      let p: THREE.Object3D;
      if (i % 5 === 0) {
        p = fencePost();
        p.position.set(side * (ROAD_WIDTH / 2 + 1.7), 0, z);
      } else if (i % 3 === 0) {
        p = tree();
        p.position.set(side * (ROAD_WIDTH / 2 + 4 + Math.random() * 11), 0, z);
      } else {
        p = bush();
        p.position.set(side * (ROAD_WIDTH / 2 + 1.4 + Math.random() * 9), 0, z);
      }
      this.props.push(p);
      scene.add(p);
    }
  }

  /** Scroll the world toward the camera by `dz` world units. */
  scroll(dz: number): void {
    this.roadTex.offset.y = (this.roadTex.offset.y + dz / TEX_LENGTH) % 1;
    this.grassTex.offset.y = (this.grassTex.offset.y + dz / ((ROAD_LENGTH + 60) / 26)) % 1;
    this.curbTop.offset.y = (this.curbTop.offset.y + dz / CURB_TOP_TILE) % 1;
    this.fluteFwd.offset.x = (this.fluteFwd.offset.x + dz / FLUTE) % 1;
    this.fluteBack.offset.x = (this.fluteBack.offset.x - dz / FLUTE + 1000) % 1;
    for (const p of this.props) {
      p.position.z += dz;
      if (p.position.z > 15) p.position.z -= PROP_SPAN;
    }
  }

  /** Cast shadows are the priciest part of the look; slow devices fall back to the blob shadows. */
  setShadows(on: boolean): void {
    this.key.castShadow = on;
  }

  followCamera(camera: THREE.Camera): void {
    this.backdrop.position.set(camera.position.x, 0, camera.position.z);
  }
}
