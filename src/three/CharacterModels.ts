import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ObstacleType } from '../config/Constants';
import { STOP_MOTION_STEP, castShadows, clay } from './Clay';
import { EnemyView, blobShadow, buildFbiPatch, buildGoggles, buildNet, buildNewsCamera, buildSign, buildSunglasses, buildTie } from './Models';

// Enemy characters from Quaternius's CC0 character pack (public/models).
// Each file holds one rigged character plus its animations; we recolor the
// named materials to match the 2D art and attach the coded props to bones.

/** The pack's characters are ~3.3 units tall; this brings them to ~2.5 like the coded ones. */
const MODEL_SCALE = 0.76;
const FACE_COLOR = 0x1c1410;

export interface CharacterSpec {
  file: string;
  clip: 'Run' | 'Run_Carry';
  /** Material name -> color, matching the character's 2D sprite. */
  colors: Record<string, number>;
  /**
   * Attach props to named bones. Return a grip for each hand that should hold
   * on to a prop instead of swinging with the run.
   */
  props(bone: (name: string) => THREE.Object3D): Grip[] | void;
}

/** A hand that stays on a prop: that arm is re-posed every frame to reach `target`. */
export interface Grip {
  arm: 'L' | 'R';
  target: THREE.Object3D;
}

/**
 * News camera carried on the right shoulder (the character's right is -X),
 * aimed at the player, with the right hand on its handle. It rides on the
 * Torso bone so the camera and the hand holding it move together.
 */
function shoulderCamera(bone: (name: string) => THREE.Object3D): Grip[] {
  const cam = buildNewsCamera();
  cam.scale.setScalar(CAMERA.scale);
  cam.position.copy(CAMERA.position);
  bone('Torso').add(cam);
  return [{ arm: 'R', target: cam.userData.grip as THREE.Object3D }];
}
export const CAMERA = { scale: 1.7, position: new THREE.Vector3(-0.62, 0.86, 0.22) };

/** Breakout Bolt's cast: government agent, news cameraman, protester. */
export const BOLT_CAST: Record<ObstacleType, CharacterSpec> = {
  agent: {
    file: 'models/Suit_Male.gltf',
    clip: 'Run',
    colors: { Skin: 0xe0a77a, Hair: 0x4a2a14 },
    props(bone) {
      const glasses = buildSunglasses(0.8);
      glasses.position.set(0, 0.62, 0.5);
      bone('Head').add(glasses);
      const tie = buildTie(0.55);
      tie.position.set(0, 0.32, 0.25);
      bone('Torso').add(tie);
    },
  },
  cameraman: {
    file: 'models/Casual_Male.gltf',
    clip: 'Run',
    colors: { Skin: 0xf0bf94, Hair: 0x6b3a1a, Shirt: 0x2f6fd6, Pants: 0x5b5f66 },
    props(bone) {
      return shoulderCamera(bone);
    },
  },
  protester: {
    file: 'models/Casual2_Male.gltf',
    clip: 'Run_Carry', // both hands forward, gripping the sign pole
    colors: { Skin: 0xe8b088, Hair: 0x7a3b16, Shirt: 0xd8402e, Pants: 0x34507e },
    props(bone) {
      const sign = buildSign(2.0);
      sign.scale.setScalar(1.6);
      // On the Body bone (not Torso) so it bobs with him but doesn't twist with the arms
      sign.position.set(-0.45, 0.45, 0.62);
      bone('Body').add(sign);
    },
  },
};

/** Sci-Fly Skedaddle's cast: FBI agent, camera person, lab scientist with a net. */
export const SCIFLY_CAST: Record<ObstacleType, CharacterSpec> = {
  // "agent" slot: the most common chaser; can be flown over or dived under
  agent: {
    file: 'models/Suit_Male.gltf',
    clip: 'Run',
    colors: { Skin: 0xb9825a, Hair: 0x1c1c1c, Black: 0x1b2a4a, Shirt: 0xf2f2f2, Details: 0x1b2a4a },
    props(bone) {
      const glasses = buildSunglasses(0.8);
      glasses.position.set(0, 0.62, 0.5);
      bone('Head').add(glasses);
      const patch = buildFbiPatch(0.62);
      patch.position.set(0, 0.42, 0.33);
      bone('Torso').add(patch);
    },
  },
  cameraman: {
    file: 'models/Casual_Male.gltf',
    clip: 'Run',
    colors: { Skin: 0xe0a77a, Hair: 0x7a3b16, Shirt: 0xe07a2f, Pants: 0x3f4652 },
    props(bone) {
      return shoulderCamera(bone);
    },
  },
  // "protester" slot: can't be flown over (the net), swerves once, forms roadblocks
  protester: {
    file: 'models/Casual2_Male.gltf',
    clip: 'Run_Carry', // both hands forward, gripping the net pole
    colors: { Skin: 0xf0c8a0, Hair: 0x8a8f96, Shirt: 0xf4f4ee, Pants: 0x4a5568 },
    props(bone) {
      const goggles = buildGoggles(0.8);
      goggles.position.set(0, 0.64, 0.5);
      bone('Head').add(goggles);
      const net = buildNet(2.0);
      net.scale.setScalar(1.6);
      // On the Body bone (not Torso) so it bobs with him but doesn't twist with the arms
      net.position.set(-0.45, 0.45, 0.62);
      bone('Body').add(net);
    },
  },
};

interface Template {
  scene: THREE.Group;
  clip: THREE.AnimationClip;
  spec: CharacterSpec;
}

let templates: Record<ObstacleType, Template> | null = null;

/** Load all three characters once. Rejects if any file fails, so the caller can fall back. */
export async function loadCharacterModels(cast: Record<ObstacleType, CharacterSpec> = BOLT_CAST): Promise<void> {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    (Object.keys(cast) as ObstacleType[]).map(async (type) => {
      const spec = cast[type];
      const gltf = await loader.loadAsync(spec.file);
      const clip = gltf.animations.find((a) => a.name === spec.clip);
      if (!clip) throw new Error(`${spec.file} has no ${spec.clip} animation`);
      // Swap the pack's PBR materials for clay ones in the same (or recolored) colors
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const swap = (m: THREE.Material) => {
          const src = m as THREE.MeshStandardMaterial;
          // The pack stores the face (eyebrows and eyes) as white, which reads as
          // tears on a clay figure; it is meant to be dark
          return clay(spec.colors[src.name] ?? (src.name === 'Face' ? FACE_COLOR : src.color.getHex()));
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
      });
      return [type, { scene: gltf.scene, clip, spec }] as const;
    })
  );
  templates = Object.fromEntries(entries) as Record<ObstacleType, Template>;
}

export function hasCharacterModels(): boolean {
  return templates !== null;
}

/** A new animated instance of a loaded character, with its props. */
export function createCharacterEnemy(type: ObstacleType): EnemyView {
  if (!templates) throw new Error('Character models not loaded');
  const t = templates[type];
  const model = SkeletonUtils.clone(t.scene) as THREE.Group;
  model.scale.setScalar(MODEL_SCALE);

  model.traverse((o) => {
    // Bind-pose bounds don't cover the running pose
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
  });

  const findBone = (name: string) => {
    const bone = model.getObjectByName(name);
    if (!bone) throw new Error(`${t.spec.file} has no bone named ${name}`);
    return bone;
  };
  const grips = (t.spec.props(findBone) ?? []).map((g) => ({
    // GLTFLoader strips the dot from bone names like "UpperArm.R"
    chain: [findBone(`LowerArm${g.arm}`), findBone(`UpperArm${g.arm}`)],
    hand: findBone(`Fist${g.arm}`),
    target: g.target,
  }));
  const holdProps = () => {
    if (grips.length === 0) return;
    model.updateMatrixWorld(true);
    for (const g of grips) reach(g.chain, g.hand, g.target);
  };

  const root = new THREE.Group();
  root.add(model);
  castShadows(root);
  root.add(blobShadow(0.8));

  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(t.clip);
  action.play();
  mixer.setTime(Math.random() * t.clip.duration); // crowds shouldn't run in lockstep
  holdProps();

  // Stop-motion: the pose only advances every 1/12 s, like a puppet shot on twos
  let pending = 0;
  let hold = Math.random() * STOP_MOTION_STEP;
  return {
    root,
    animate(dt, rate) {
      pending += dt * rate;
      hold += dt;
      if (hold < STOP_MOTION_STEP) return;
      hold %= STOP_MOTION_STEP;
      mixer.update(pending);
      pending = 0;
      holdProps(); // the run cycle just swung the arms; put the hands back on their props
    },
  };
}

const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const vT = new THREE.Vector3();
const qSwing = new THREE.Quaternion();
const qWorld = new THREE.Quaternion();
const qParent = new THREE.Quaternion();

/**
 * Tiny inverse-kinematics pass (cyclic coordinate descent): turn each bone in
 * `chain` (ordered from the hand toward the shoulder) so `hand` lands on `target`.
 */
function reach(chain: THREE.Object3D[], hand: THREE.Object3D, target: THREE.Object3D, passes = 8): void {
  target.getWorldPosition(vT);
  for (let i = 0; i < passes; i++) {
    for (const bone of chain) {
      bone.getWorldPosition(vB);
      hand.getWorldPosition(vA).sub(vB).normalize();
      const toTarget = vB.subVectors(vT, vB).normalize();
      qSwing.setFromUnitVectors(vA, toTarget);
      // Apply the world-space swing, then convert back to the bone's local space
      bone.getWorldQuaternion(qWorld).premultiply(qSwing);
      bone.parent!.getWorldQuaternion(qParent).invert();
      bone.quaternion.copy(qParent.multiply(qWorld));
      bone.updateMatrixWorld(true);
    }
  }
}
