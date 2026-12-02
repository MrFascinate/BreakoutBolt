import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { castShadows, clay } from './Clay';
import { Hero } from './Hero';
import { blobShadow } from './Models';

// Sci-Fly, the drone from the Hood Science comic. His body is a clay model
// sculpted from the approved character art (public/models/SciFly.glb); the
// propellers are added here so they can spin.

/** Model units -> world units. His arm span ends up just under a lane wide. */
const SCALE = 1.0;
/**
 * The generated mesh came out a little tall and squashed front-to-back.
 * These restore the approved silhouette: a wide bowl, clearly wider than tall.
 */
const FIX = new THREE.Vector3(1, 0.92, 1.3);
/** Height of his body centre above the road while cruising. */
const HOVER = 1.5;
const CRUISE_TILT = -0.16; // nose down a little, like a drone flying forward
const PROP_RADIUS = 0.37;
const DISC_OPACITY = 0.3;

/** Tops of the four motor hubs, measured on the mesh (model space, face toward +Z). */
const HUBS: [number, number, number][] = [
  [0.683, 0.549, -0.004],
  [-0.683, 0.549, -0.004],
  [0.874, 0.082, 0.082],
  [-0.874, 0.082, 0.082],
];

let template: THREE.Object3D | null = null;

function blurTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.25)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export async function loadSciFly(): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync('models/SciFly.glb');
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Matte clay, lit like everything else on the set
    const src = mesh.material as THREE.MeshStandardMaterial;
    mesh.material = new THREE.MeshLambertMaterial({ map: src.map, color: 0xd9d9d9 });
  });
  template = gltf.scene;
}

export function createSciFlyHero(): Hero {
  if (!template) throw new Error('Sci-Fly model not loaded');
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // He flies away from the camera, so we see the back of his head (like Bolt)
  const model = template.clone(true);
  model.scale.copy(FIX).multiplyScalar(SCALE);
  model.rotation.y = Math.PI;
  body.add(model);

  const lit: THREE.MeshLambertMaterial[] = [];
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) lit.push(mesh.material as THREE.MeshLambertMaterial);
  });

  // Propellers: a two-blade clay prop on each motor, plus a faint blur disc
  const bladeMat = clay(0x6fc892, 'scifly');
  lit.push(bladeMat);
  const bladeGeom = new THREE.SphereGeometry(1, 14, 8);
  // Soft-edged so it reads as motion blur rather than a plate
  const discMat = new THREE.MeshBasicMaterial({ map: blurTexture(), color: 0xc4f7d8, transparent: true, opacity: DISC_OPACITY, depthWrite: false, side: THREE.DoubleSide });
  const discGeom = new THREE.CircleGeometry(PROP_RADIUS, 24);
  const props: THREE.Group[] = [];
  HUBS.forEach(([x, y, z], i) => {
    const prop = new THREE.Group();
    // Same transform as the model: scaled, then turned to face away from the camera
    prop.position.set(-x * FIX.x * SCALE, y * FIX.y * SCALE + 0.015, -z * FIX.z * SCALE);
    const blades = new THREE.Mesh(bladeGeom, bladeMat);
    blades.scale.set(PROP_RADIUS, 0.014, 0.075);
    prop.add(blades);
    const disc = new THREE.Mesh(discGeom, discMat);
    disc.rotation.x = -Math.PI / 2;
    prop.add(disc);
    prop.rotation.y = i * 0.9;
    prop.userData.dir = i % 2 === 0 ? 1 : -1; // neighbours spin opposite ways, like a real quadcopter
    body.add(prop);
    props.push(prop);
  });

  castShadows(root);

  // Status lamp: a glow under his belly that pools on the road
  const lamp = new THREE.PointLight(0x7dffb0, 0, 7, 1.6);
  lamp.position.set(0, -0.7, 0);
  body.add(lamp);

  const shadow = blobShadow(0.9);
  root.add(shadow);

  let spin = 34; // rad/s
  let stopped = false;

  const hero: Hero = {
    root,
    body,
    leanScale: 2.2, // drones bank hard into a turn
    touchesGround: false,
    reset() {
      body.rotation.set(CRUISE_TILT, 0, 0);
      body.position.set(0, HOVER, 0);
      body.scale.set(1, 1, 1);
      stopped = false;
    },
    pose(cycle) {
      // Stop-motion hover: bob and wobble in held poses
      const p = cycle * Math.PI * 2;
      body.position.y = HOVER + Math.sin(p * 0.5) * 0.09;
      body.rotation.x = CRUISE_TILT + Math.sin(p * 0.25) * 0.03;
      body.rotation.z = Math.sin(p * 0.5 + 1) * 0.05;
    },
    jumpPose(k) {
      // Nose up on the climb, nose down on the way back
      body.rotation.x = CRUISE_TILT + Math.cos(k * Math.PI) * 0.34;
    },
    slidePose(ease) {
      // Dive: drop to just above the road and pitch forward
      if (ease > 0) {
        body.position.y = HOVER - (HOVER - 0.55) * ease;
        body.rotation.x = CRUISE_TILT - 0.3 * ease;
      }
      body.scale.set(1 + 0.08 * ease, 1 - 0.2 * ease, 1 + 0.08 * ease);
    },
    setLamp(state, timeMs, pulse) {
      const blink = Math.floor(timeMs / 220) % 2 === 0;
      if (state === 'overdrive') lamp.color.setHex(0xffffff);
      else if (state === 'shield') lamp.color.setHex(0x59c8ff);
      else if (state === 'danger') lamp.color.setHex(blink ? 0xff3030 : 0x801010);
      else lamp.color.setHex(0x7dffb0);
      lamp.intensity = state === 'dead' ? 0 : 10 * pulse * (state === 'overdrive' ? 1.8 : state === 'danger' ? 1.4 : 1);
    },
    setTint(hex) {
      for (const m of lit) m.emissive.setHex(hex);
    },
    deathPose(k) {
      // Props cut out; he tips over and drops onto the road
      stopped = true;
      const fall = k * k;
      body.position.y = HOVER + (0.5 - HOVER) * fall;
      body.rotation.set(CRUISE_TILT - fall * 0.5, 0, fall * 1.1);
      root.position.y = 0;
      lamp.intensity = 0;
    },
    tick(dt, overdrive) {
      const target = stopped ? 0 : overdrive ? 60 : 34;
      spin += (target - spin) * Math.min(1, dt * 6);
      for (const prop of props) prop.rotation.y += spin * dt * (prop.userData.dir as number);
      discMat.opacity = DISC_OPACITY * Math.min(1, spin / 34);
      // The contact shadow stays on the road and fades as he climbs
      const height = root.position.y + body.position.y;
      shadow.position.y = 0.02 - root.position.y;
      shadow.scale.setScalar(1 / (1 + height * 0.18));
    },
  };
  hero.reset();
  return hero;
}
