import * as THREE from 'three';
import { castShadows, clay } from './Clay';

export type PowerKind = 'shield' | 'magnet' | 'battery';

/** Tinted cellophane: see-through, but not a glow. */
const glowMat = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** Classic zig-zag lightning bolt, extruded so it reads as a coin-like collectible. */
function boltGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.1, 0.5);
  s.lineTo(-0.22, 0.02);
  s.lineTo(0.0, 0.02);
  s.lineTo(-0.12, -0.5);
  s.lineTo(0.24, 0.06);
  s.lineTo(0.02, 0.06);
  s.lineTo(0.18, 0.5);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
  g.center();
  return g;
}

let boltGeom: THREE.BufferGeometry | null = null;

/** Energy-bolt collectible: a chunky bright-yellow clay lightning bolt. */
export function buildEnergyBolt(): THREE.Group {
  boltGeom ??= boltGeometry();
  // A little self-light keeps them readable in shade and at a distance
  const mat = clay(0xffd21f, 'pickup');
  mat.emissive.setHex(0x8a5a00);
  const g = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(new THREE.Mesh(boltGeom, mat));
  spin.scale.setScalar(1.25);
  g.add(spin);
  castShadows(g);
  g.userData.spin = spin;
  return g;
}

/** Power-up token: a cardboard disc with a clay rim and a clay icon on each face. */
export function buildPowerUp(kind: PowerKind): THREE.Group {
  const color = { shield: 0x3fa0e8, magnet: 0xe8483f, battery: 0x3fc864 }[kind];
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 28), clay(0xf0e2c0));
  disc.rotation.x = Math.PI / 2;
  const rimMat = clay(color, 'pickup');
  rimMat.emissive.setHex(color).multiplyScalar(0.25);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.085, 10, 36), rimMat);

  const icon = new THREE.Group();
  if (kind === 'shield') {
    const s = new THREE.Shape();
    s.moveTo(0, 0.32);
    s.lineTo(0.26, 0.22);
    s.quadraticCurveTo(0.26, -0.18, 0, -0.34);
    s.quadraticCurveTo(-0.26, -0.18, -0.26, 0.22);
    s.closePath();
    const geom = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
    geom.center();
    icon.add(new THREE.Mesh(geom, clay(0x5ab4f0)));
  } else if (kind === 'magnet') {
    const arc = new THREE.TorusGeometry(0.2, 0.08, 10, 24, Math.PI);
    const m = new THREE.Mesh(arc, clay(0xe8322e));
    m.rotation.z = Math.PI;
    icon.add(m);
    for (const x of [-0.2, 0.2]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), clay(0xdddddd));
      tip.position.set(x, 0.08, 0);
      icon.add(tip);
    }
    icon.position.y = 0.05;
  } else {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.46, 16), clay(0x2c9e4b));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), clay(0xcccccc));
    cap.position.y = 0.27;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.12, 16), clay(0xb8ff5a));
    band.position.y = 0.08;
    icon.add(body, cap, band);
  }
  // The whole token turns as one piece; the same icon sits on both faces
  const token = new THREE.Group();
  icon.position.z += 0.09;
  const back = icon.clone();
  back.position.z = -icon.position.z;
  back.rotation.y = Math.PI;
  token.add(disc, ring, icon, back);
  g.add(token);
  castShadows(g);
  g.userData.spin = token;
  g.userData.ring = new THREE.Group(); // kept for the game loop, which used to tumble a separate ring
  return g;
}

/** Blue cellophane bubble on a wire frame that surrounds Bolt while the shield is up. */
export function buildShieldBubble(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.35, 32, 20), glowMat(0x8fd0ff, 0.22));
  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.38, 1),
    new THREE.MeshBasicMaterial({ color: 0x8fd8ff, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false })
  );
  g.add(shell, wire);
  g.position.y = 1.15;
  g.userData.wire = wire;
  return g;
}

/** Pulsing ring at Bolt's feet while the magnet is active. */
export function buildMagnetRing(): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 48), glowMat(0xff5a5a, 0.7));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  return ring;
}
