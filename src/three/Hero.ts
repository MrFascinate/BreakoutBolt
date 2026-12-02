import * as THREE from 'three';
import { animateRun, buildBolt } from './Models';

/** What the status lamp should show; each hero decides how. */
export type LampState = 'normal' | 'shield' | 'danger' | 'overdrive' | 'dead';

/**
 * The playable character. Game3D owns the gameplay (lanes, jump arc, timing)
 * and moves `root`; the hero only knows how to pose and light itself, so a
 * different character can be dropped in without touching the game rules.
 */
export interface Hero {
  /** Moved around the world by the game (lane x, jump y). */
  root: THREE.Group;
  /** Leans into lane changes; the hero's own poses also live here. */
  body: THREE.Group;
  /** How strongly the body banks during a lane change (1 = Bolt). */
  leanScale: number;
  /** Kick up dust when a jump lands / sparks while sliding. */
  touchesGround: boolean;
  /** Back to the neutral pose for a new run. */
  reset(): void;
  /** Stop-motion pose for the run cycle; `cycle` counts strides. */
  pose(cycle: number): void;
  /** Applied after `pose` while jumping; k runs 0..1 through the jump. */
  jumpPose(k: number): void;
  /** Applied after `pose` while sliding; ease is 0..1, and 0 restores the pose. */
  slidePose(ease: number): void;
  /** Show Bolt's/Sci-Fly's state. `pulse` is a 0.7..1 flicker. */
  setLamp(state: LampState, timeMs: number, pulse: number): void;
  /** Flash the whole character (hit = red, Overdrive = blue, 0 = off). */
  setTint(hex: number): void;
  /** Losing animation; k runs 0..1. */
  deathPose(k: number, timeMs: number): void;
  /** Smooth per-frame motion that isn't stop-motion (e.g. propellers). */
  tick(dt: number, overdrive: boolean): void;
}

const BULB_LIGHT = 16; // candela; enough to pool warm light on the road around Bolt

/** Bolt: runs on two legs, and his bulb antenna is the status lamp. */
export function createBoltHero(): Hero {
  const rig = buildBolt();
  // Give the bulb its own material so its color can show Bolt's state
  const sharedBulb = rig.bulb.material as THREE.MeshBasicMaterial;
  const bulbMat = sharedBulb.clone();
  const lit: (THREE.MeshStandardMaterial | THREE.MeshLambertMaterial)[] = [];
  rig.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.material === sharedBulb) mesh.material = bulbMat;
    const m = mesh.material;
    if ((m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial) && !lit.includes(m)) lit.push(m);
  });

  return {
    root: rig.root,
    body: rig.body,
    leanScale: 1,
    touchesGround: true,
    reset() {
      rig.body.rotation.set(0, 0, 0);
      rig.body.position.set(0, 0, 0);
      rig.body.scale.set(1, 1, 1);
    },
    pose(cycle) {
      animateRun(rig, cycle, 1, 0.95);
    },
    jumpPose() {
      // Tucked legs, arms thrown up
      rig.leftLeg.rotation.x = -0.9;
      rig.rightLeg.rotation.x = 0.5;
      rig.leftArm.rotation.x = rig.rightArm.rotation.x = -2.4;
    },
    slidePose(ease) {
      // Cartoon crouch: squash down and lean back slightly (a full lean-back
      // tips the big head into the camera)
      rig.body.rotation.x = 0.3 * ease;
      rig.body.scale.set(1 + 0.12 * ease, 1 - 0.45 * ease, 1 + 0.12 * ease);
      if (ease > 0) rig.body.position.y = 0;
    },
    setLamp(state, timeMs, pulse) {
      const overdrive = state === 'overdrive';
      if (overdrive) bulbMat.color.setHex(0xffffff);
      else if (state === 'shield') bulbMat.color.setHex(0x59c8ff);
      else if (state === 'danger') bulbMat.color.setHex(Math.floor(timeMs / 220) % 2 ? 0xff3030 : 0x801010);
      else if (state === 'dead') bulbMat.color.setHex(Math.floor(timeMs / 120) % 2 ? 0x552222 : 0x111111);
      else bulbMat.color.setHex(0xffd84a);
      rig.bulb.scale.setScalar(pulse * (overdrive ? 1.35 : 1));
      rig.bulbLight.color.copy(bulbMat.color);
      rig.bulbLight.intensity = BULB_LIGHT * pulse * (overdrive ? 1.8 : 1);
    },
    setTint(hex) {
      for (const m of lit) m.emissive.setHex(hex);
    },
    deathPose(k, timeMs) {
      // Topples over during the pause before Game Over
      rig.root.rotation.x = -k * k * 1.45;
      rig.root.position.y = Math.sin(k * Math.PI) * 0.4;
      this.setLamp('dead', timeMs, 1);
    },
    tick() { /* Bolt is fully stop-motion */ },
  };
}
