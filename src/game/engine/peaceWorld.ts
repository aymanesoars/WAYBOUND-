/**
 * Composite procedural 3D builders for the massive northern Peace Sanctuary Island
 * (Grand Courtyard, Blossom Gardens + reflecting pond, Skyward Observatory with rotating
 * golden astrolabe rings, Peace Harbor Cove + sailboat, Harmony Chimes),
 * the 68m Grand Skybridge, Wind-Boost Rings, and Waypoint Crystals.
 */

import * as THREE from 'three';
import {
  LANDMARK_POSITIONS,
  PEACE_ISLAND,
  SEA_BRIDGES,
  SEA_ISLETS,
  WATER_LEVEL,
  terrainHeightAt,
  walkableHeightAt,
} from '../world/terrain';
import { ESCAPE_BOOST_RINGS } from '../missions';
import { createBriarArchModel, createDockModel, createLanternPostModel } from './models';
import type { ProceduralTextureSet } from './textures';

export interface BoostRingRig {
  id: string;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  cooldown: number;
}

export interface WaypointCrystalRig {
  group: THREE.Group;
  crystal: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface OceanGateBarrier {
  id: string;
  label: string;
  group: THREE.Group;
  curtain: THREE.Mesh;
  lockCrystal: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface BirdRig {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  cx: number;
  cz: number;
  orbitR: number;
  height: number;
  speed: number;
  phase: number;
}

export interface ButterflyRig {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  homeX: number;
  homeY: number;
  homeZ: number;
  radius: number;
  speed: number;
  phase: number;
}

export interface PeacePracticeTarget {
  group: THREE.Group;
  orb: THREE.Mesh;
  ring: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  respawnTimer: number;
  active: boolean;
}

export interface PeaceWorldDecor {
  group: THREE.Group;
  observatoryRings: THREE.Mesh[];
  lighthouseBeacon: THREE.Mesh | null;
  chimes: Array<{ group: THREE.Group; orb: THREE.Mesh; x: number; y: number; z: number; cooldown: number; noteIndex: number }>;
  birds: BirdRig[];
  butterflies: ButterflyRig[];
  lanternBraziers: Array<{ id: string; label: string; x: number; y: number; z: number }>;
  practiceTargets: PeacePracticeTarget[];
}

/** Build 3 unmistakable sealed Sea-Gate archways blocking West, Center, and East crossings until missions finish! */
export function buildOceanGateBarriers(textures: ProceduralTextureSet): OceanGateBarrier[] {
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b353b,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc97044,
    roughness: 0.45,
    metalness: 0.28,
  });

  const gates: Array<{ id: string; label: string; bridgeId: string; width: number }> = [
    { id: 'gate-west', label: 'West Ocean Gate', bridgeId: 'br-w0', width: 8.6 },
    { id: 'gate-center', label: 'Crown Causeway Gate', bridgeId: 'br-c0', width: 7.8 },
    { id: 'gate-east', label: 'East Ocean Gate', bridgeId: 'br-e0', width: 8.4 },
  ];

  const built: OceanGateBarrier[] = [];
  for (const g of gates) {
    const br = SEA_BRIDGES.find((b) => b.id === g.bridgeId);
    if (!br) continue;
    const gx = br.ax;
    const gz = br.az;
    const gy = walkableHeightAt(gx, gz);
    const yaw = Math.atan2(br.bx - br.ax, br.bz - br.az);

    const group = new THREE.Group();
    group.position.set(gx, gy, gz);
    group.rotation.y = yaw;

    // Twin heavy basalt gate pylons + warning lintel arch
    const halfW = g.width * 0.5;
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 7.2, 1.25), stoneMat);
      pylon.position.set(side * halfW, 3.6, 0);
      group.add(pylon);
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xff6b45 }));
      cap.position.set(side * halfW, 7.7, 0);
      group.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(g.width + 1.8, 0.9, 1.35), trimMat);
    lintel.position.set(0, 7.1, 0);
    group.add(lintel);

    // Tall glowing crimson-amber sealed energy curtain
    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(g.width - 0.8, 6.7),
      new THREE.MeshBasicMaterial({
        color: 0xff5a36,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    curtain.position.set(0, 3.4, 0);
    group.add(curtain);

    // Giant floating spinning lock diamond right in front of the player's eyes!
    const lockCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({ color: 0xffcf5c }),
    );
    lockCrystal.scale.set(0.85, 1.25, 0.85);
    lockCrystal.position.set(0, 4.1, 0.5);
    group.add(lockCrystal);

    // Ground danger threshold stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(g.width, 0.14, 0.9),
      new THREE.MeshBasicMaterial({ color: 0xff6b45, transparent: true, opacity: 0.82 }),
    );
    stripe.position.set(0, 0.08, 0);
    group.add(stripe);

    built.push({
      id: g.id,
      label: g.label,
      group,
      curtain,
      lockCrystal,
      x: gx,
      y: gy,
      z: gz,
      radius: g.width * 0.56,
    });
  }

  return built;
}

/** Build ALL 15 real walkable 3D ocean bridges linking Danger Island, 8 Sea Islets, and Peace Island. */
export function buildGrandSkybridge(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const safeStoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.06,
  });
  const hazardStoneMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b3a,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.9,
    metalness: 0.08,
  });
  const safeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2be74,
    roughness: 0.34,
    metalness: 0.25,
  });
  const hazardTrimMat = new THREE.MeshStandardMaterial({
    color: 0x9c4130,
    roughness: 0.55,
    metalness: 0.2,
  });
  const safeGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7ef3e0,
    transparent: true,
    opacity: 0.86,
  });
  const goldGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffe28f,
    transparent: true,
    opacity: 0.9,
  });
  const hazardGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff6b45,
    transparent: true,
    opacity: 0.82,
  });

  const upVec = new THREE.Vector3(0, 1, 0);

  for (const br of SEA_BRIDGES) {
    const isSafe = br.kind === 'safe';
    const stoneMat = isSafe ? safeStoneMat : hazardStoneMat;
    const trimMat = isSafe ? safeTrimMat : hazardTrimMat;
    const halfW = br.halfWidth;
    const totalHoriz = Math.hypot(br.bx - br.ax, br.bz - br.az);
    const segments = Math.max(8, Math.round(totalHoriz / 4.2));
    const yaw = Math.atan2(br.bx - br.ax, br.bz - br.az);

    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const tMid = (t0 + t1) * 0.5;

      const x0 = br.ax + (br.bx - br.ax) * t0;
      const z0 = br.az + (br.bz - br.az) * t0;
      const y0 = br.ay + (br.by - br.ay) * t0 + Math.sin(t0 * Math.PI) * br.archBoost;

      const x1 = br.ax + (br.bx - br.ax) * t1;
      const z1 = br.az + (br.bz - br.az) * t1;
      const y1 = br.ay + (br.by - br.ay) * t1 + Math.sin(t1 * Math.PI) * br.archBoost;

      const xMid = (x0 + x1) * 0.5;
      const yMid = (y0 + y1) * 0.5;
      const zMid = (z0 + z1) * 0.5;
      const segHoriz = Math.hypot(x1 - x0, z1 - z0);
      const segLen = Math.hypot(segHoriz, y1 - y0) + 0.36;
      const pitch = -Math.atan2(y1 - y0, segHoriz);

      const segGroup = new THREE.Group();
      segGroup.position.set(xMid, yMid, zMid);
      segGroup.rotation.order = 'YXZ';
      segGroup.rotation.y = yaw;
      segGroup.rotation.x = pitch;

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 2, 0.72, segLen),
        stoneMat,
      );
      deck.position.y = -0.36;
      deck.receiveShadow = true;
      segGroup.add(deck);

      const rune = new THREE.Mesh(
        new THREE.BoxGeometry(isSafe ? 0.44 : 0.34, 0.06, segLen * 0.8),
        isSafe ? (i % 2 === 0 ? safeGlowMat : goldGlowMat) : hazardGlowMat,
      );
      rune.position.y = 0.02;
      segGroup.add(rune);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, isSafe ? 0.78 : 0.48, segLen), stoneMat);
        rail.position.set(side * (halfW - 0.18), isSafe ? 0.36 : 0.22, 0);
        segGroup.add(rail);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, segLen), trimMat);
        cap.position.set(side * (halfW - 0.18), isSafe ? 0.78 : 0.49, 0);
        segGroup.add(cap);
      }

      group.add(segGroup);

      // Vertical stone support piers & glowing skyway arch gates
      if (i > 0 && i < segments && i % (isSafe ? 5 : 6) === 0) {
        const pierH = Math.max(4, yMid - WATER_LEVEL + 5.5);
        const pierGroup = new THREE.Group();
        pierGroup.position.set(xMid, yMid, zMid);
        pierGroup.rotation.y = yaw;

        for (const side of [-1, 1]) {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, pierH, 7), stoneMat);
          pier.position.set(side * (halfW - 0.6), -pierH * 0.5 - 0.3, 0);
          pierGroup.add(pier);
        }

        if (isSafe && i === Math.floor(segments / 2)) {
          const archL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), stoneMat);
          archL.position.set(-halfW, 2.6, 0);
          const archR = archL.clone();
          archR.position.x = halfW;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 1.0, 0.52, 0.62), trimMat);
          beam.position.set(0, 5.2, 0);
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), goldGlowMat);
          orb.position.set(0, 6.0, 0);
          pierGroup.add(archL, archR, beam, orb);
        } else if (!isSafe && i === Math.floor(segments / 2)) {
          for (const side of [-1, 1]) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.3, 5), hazardGlowMat);
            spike.position.set(side * (halfW - 0.15), 1.5, 0);
            pierGroup.add(spike);
          }
        }
        group.add(pierGroup);
      }
      // keep unused upVec check avoided
      void tMid;
      void upVec;
    }
  }

  // Decorate the 8 real 3D sea islets so every island reads dramatically across the Abyssal Strait!
  for (const isl of SEA_ISLETS) {
    const iy = walkableHeightAt(isl.x, isl.z);
    if (isl.kind === 'hazard_center') {
      const arch = createBriarArchModel();
      arch.position.set(isl.x, iy - 0.15, isl.z);
      arch.rotation.y = isl.z < -160 ? 0.2 : -0.15;
      arch.scale.setScalar(1.25);
      group.add(arch);
      const emberRing = new THREE.Mesh(
        new THREE.RingGeometry(4.2, 5.2, 24),
        hazardGlowMat,
      );
      emberRing.rotation.x = -Math.PI / 2;
      emberRing.position.set(isl.x, iy + 0.12, isl.z);
      group.add(emberRing);
    } else {
      const isWest = isl.kind === 'safe_west';
      const beaconRing = new THREE.Mesh(
        new THREE.RingGeometry(3.4, 4.3, 24),
        isWest ? safeGlowMat : goldGlowMat,
      );
      beaconRing.rotation.x = -Math.PI / 2;
      beaconRing.position.set(isl.x, iy + 0.12, isl.z);
      group.add(beaconRing);

      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + 0.4;
        const post = createLanternPostModel(textures);
        const lx = isl.x + Math.cos(ang) * 7.8;
        const lz = isl.z + Math.sin(ang) * 7.8;
        post.position.set(lx, terrainHeightAt(lx, lz), lz);
        post.rotation.y = -ang;
        group.add(post);
      }

      const tree = createBlossomTree(1.05, isWest ? 3 : 2);
      tree.position.set(isl.x + (isWest ? -6.5 : 6.5), terrainHeightAt(isl.x + (isWest ? -6.5 : 6.5), isl.z + 2.5) - 0.15, isl.z + 2.5);
      group.add(tree);
    }
  }

  return group;
}

function createBlossomTree(scale: number, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f513c, roughness: 0.92 });
  const leafColors = [0xfff3e6, 0xf8d2e2, 0xf7e39c, 0x8ce2b8];
  const m1 = new THREE.MeshStandardMaterial({ color: leafColors[variant % leafColors.length], roughness: 0.64, flatShading: true });
  const m2 = new THREE.MeshStandardMaterial({ color: leafColors[(variant + 1) % leafColors.length], roughness: 0.64, flatShading: true });
  const m3 = new THREE.MeshStandardMaterial({ color: leafColors[(variant + 2) % leafColors.length], roughness: 0.66, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 3.6, 6), trunkMat);
  trunk.position.y = 1.8;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), m1);
  c1.position.set(0, 4.3, 0);
  c1.scale.set(1.25, 0.85, 1.25);
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), m2);
  c2.position.set(1.2, 3.7, 0.65);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), m3);
  c3.position.set(-1.15, 3.6, -0.5);
  g.add(c1, c2, c3);

  g.scale.setScalar(scale);
  return g;
}

/** Lush multi-biome landmarks, living nature, and interactive playables across the huge 74m Peace Sanctuary Island. */
export function buildPeaceSanctuaryDecor(textures: ProceduralTextureSet): PeaceWorldDecor {
  const group = new THREE.Group();
  const observatoryRings: THREE.Mesh[] = [];
  const chimes: PeaceWorldDecor['chimes'] = [];
  const birds: BirdRig[] = [];
  const butterflies: ButterflyRig[] = [];
  const lanternBraziers: PeaceWorldDecor['lanternBraziers'] = [];
  const practiceTargets: PeacePracticeTarget[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.88 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0c96e,
    roughness: 0.28,
    metalness: 0.24,
  });

  // 1. Grand Sanctuary Courtyard lantern ring + arrival golden halo
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    if (Math.abs(Math.cos(ang)) < 0.32) continue; // Keep south/north promenades open
    const lx = PEACE_ISLAND.x + Math.cos(ang) * 16.5;
    const lz = PEACE_ISLAND.z + Math.sin(ang) * 16.5;
    const post = createLanternPostModel(textures);
    post.position.set(lx, walkableHeightAt(lx, lz), lz);
    post.rotation.y = -ang + Math.PI * 0.5;
    group.add(post);
  }
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(6.2, 8.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xffdf7a, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(PEACE_ISLAND.x, walkableHeightAt(PEACE_ISLAND.x, PEACE_ISLAND.z) + 0.1, PEACE_ISLAND.z);
  group.add(halo);

  // Courtyard Sky Lantern Wishing Brazier (press E to launch floating golden lanterns!)
  const brazierSpots: Array<{ id: string; label: string; x: number; z: number }> = [
    { id: 'lantern-courtyard', label: 'Launch Wish Lantern', x: PEACE_ISLAND.x - 9.5, z: PEACE_ISLAND.z + 9.5 },
    { id: 'lantern-harbor', label: 'Launch Harbor Lantern', x: LANDMARK_POSITIONS.peaceHarbor.x + 8.0, z: LANDMARK_POSITIONS.peaceHarbor.z + 6.5 },
  ];
  for (const bz of brazierSpots) {
    const by = walkableHeightAt(bz.x, bz.z);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 1.15, 8), stoneMat);
    pedestal.position.set(bz.x, by + 0.55, bz.z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.72, 0.45, 8), goldMat);
    bowl.position.set(bz.x, by + 1.25, bz.z);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffdb7a }));
    flame.position.set(bz.x, by + 1.85, bz.z);
    group.add(pedestal, bowl, flame);
    lanternBraziers.push({ id: bz.id, label: bz.label, x: bz.x, y: by, z: bz.z });
  }

  // Park benches & colorful wildflower beds around the Courtyard
  const flowerColors = [0xffa6c4, 0xffe47a, 0x8ef5ea, 0xc9a0ff];
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI * 0.25 + i * Math.PI * 0.5;
    const bx = PEACE_ISLAND.x + Math.cos(ang) * 19.5;
    const bz = PEACE_ISLAND.z + Math.sin(ang) * 19.5;
    const by = walkableHeightAt(bx, bz);
    const bench = new THREE.Group();
    bench.position.set(bx, by, bz);
    bench.rotation.y = -ang + Math.PI * 0.5;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.8), woodMat);
    seat.position.y = 0.55;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.16), woodMat);
    back.position.set(0, 0.92, -0.34);
    for (const sx of [-1.0, 1.0]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.72), stoneMat);
      leg.position.set(sx, 0.27, 0);
      bench.add(leg);
    }
    bench.add(seat, back);
    group.add(bench);
  }
  for (let i = 0; i < 28; i++) {
    const ang = i * 2.39996;
    const rad = 11 + (i % 7) * 8.2;
    const fx = PEACE_ISLAND.x + Math.cos(ang) * rad;
    const fz = PEACE_ISLAND.z + Math.sin(ang) * rad;
    const fy = terrainHeightAt(fx, fz);
    if (fy < WATER_LEVEL + 1.5) continue;
    const matF = new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] });
    for (let k = 0; k < 3; k++) {
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), matF);
      fl.position.set(fx + (k - 1) * 0.55, fy + 0.18, fz + ((k % 2) - 0.5) * 0.45);
      group.add(fl);
    }
  }

  // 2. Blossom Terrace Gardens (west wing): glowing reflecting pond + lily pads + lotuses + stepping stones + fountain!
  const bg = LANDMARK_POSITIONS.blossomGardens;
  const bgY = walkableHeightAt(bg.x, bg.z);
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(8.4, 32),
    new THREE.MeshBasicMaterial({ color: 0x5ccfd6, transparent: true, opacity: 0.88 }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(bg.x, bgY + 0.08, bg.z);
  const pondRim = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.42, 6, 32), stoneMat);
  pondRim.rotation.x = Math.PI / 2;
  pondRim.position.set(bg.x, bgY + 0.12, bg.z);
  const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 1.4, 10), stoneMat);
  fountainBase.position.set(bg.x, bgY + 0.7, bg.z);
  const fountainTop = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), new THREE.MeshBasicMaterial({ color: 0xaef9ff, transparent: true, opacity: 0.85 }));
  fountainTop.position.set(bg.x, bgY + 1.8, bg.z);
  group.add(pond, pondRim, fountainBase, fountainTop);

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x4fb36c, roughness: 0.72 });
  const lotusMat = new THREE.MeshBasicMaterial({ color: 0xffb6d1 });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.25;
    const lr = 3.2 + (i % 3) * 1.45;
    const lx = bg.x + Math.cos(ang) * lr;
    const lz = bg.z + Math.sin(ang) * lr;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.06, 12), lilyMat);
    pad.position.set(lx, bgY + 0.14, lz);
    group.add(pad);
    if (i % 2 === 0) {
      const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), lotusMat);
      lotus.position.set(lx, bgY + 0.28, lz);
      group.add(lotus);
    }
  }

  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const tx = bg.x + Math.cos(ang) * 14.5;
    const tz = bg.z + Math.sin(ang) * 14.5;
    const tree = createBlossomTree(1.0 + (i % 3) * 0.2, i);
    tree.position.set(tx, terrainHeightAt(tx, tz) - 0.12, tz);
    group.add(tree);
  }

  // 3. Skyward Observatory (east ridge): grand elevated astrolabe with 3 rotating golden rings!
  const obs = LANDMARK_POSITIONS.skyObservatory;
  const obsY = walkableHeightAt(obs.x, obs.z);
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 10.2, 0.9, 16), stoneMat);
  dais.position.set(obs.x, obsY + 0.25, obs.z);
  group.add(dais);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.6, 5.4, 8), stoneMat);
    col.position.set(obs.x + Math.cos(ang) * 7.6, obsY + 2.9, obs.z + Math.sin(ang) * 7.6);
    group.add(col);
  }
  const ringRadii = [5.5, 4.0, 2.6];
  ringRadii.forEach((rad, i) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.18, 8, 36), goldMat);
    r.position.set(obs.x, obsY + 6.7, obs.z);
    r.rotation.set(i * 0.7, i * 0.9, 0);
    group.add(r);
    observatoryRings.push(r);
  });
  const obsCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.05, 0),
    new THREE.MeshBasicMaterial({ color: 0x7ef7e6 }),
  );
  obsCore.position.set(obs.x, obsY + 6.7, obs.z);
  group.add(obsCore);

  // 4. Peace Harbor Cove (far north sandy shore) + Scenic Coastal Lighthouse!
  const ph = LANDMARK_POSITIONS.peaceHarbor;
  const harborDock = createDockModel(textures);
  harborDock.rotation.y = Math.PI * 0.5;
  harborDock.position.set(ph.x, WATER_LEVEL + 0.65, ph.z - 9.5);
  group.add(harborDock);

  const lhX = ph.x + 19;
  const lhZ = ph.z - 2;
  const lhY = terrainHeightAt(lhX, lhZ);
  const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.5, 13.5, 12), stoneMat);
  lhTower.position.set(lhX, lhY + 6.5, lhZ);
  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 2.02, 2.6, 12),
    new THREE.MeshStandardMaterial({ color: 0x4ca8f0, roughness: 0.4 }),
  );
  lhStripe.position.set(lhX, lhY + 9.2, lhZ);
  const lhDome = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.2, 12), goldMat);
  lhDome.position.set(lhX, lhY + 14.3, lhZ);
  const lighthouseBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(2.8, 0.16, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe48c, transparent: true, opacity: 0.85 }),
  );
  lighthouseBeacon.position.set(lhX, lhY + 12.6, lhZ);
  lighthouseBeacon.rotation.x = Math.PI * 0.5;
  group.add(lhTower, lhStripe, lhDome, lighthouseBeacon);

  // Additional scenic grove trees around the expanded 74m Peace Island perimeter
  const extraTrees: Array<[number, number, number, number]> = [
    [-26, 36, 1.35, 0], [26, 38, 1.25, 2], [-48, -28, 1.4, 1], [48, -26, 1.3, 3],
    [-22, -48, 1.35, 1], [22, -46, 1.3, 0], [-54, 16, 1.25, 2], [56, 14, 1.3, 0],
    [-36, -38, 1.25, 3], [36, -40, 1.35, 2], [-18, 48, 1.2, 1], [18, 50, 1.25, 3],
    [-58, -6, 1.3, 0], [58, -8, 1.25, 1], [-12, -56, 1.2, 2], [12, -58, 1.3, 0],
  ];
  for (const [ox, oz, s, v] of extraTrees) {
    const tx = PEACE_ISLAND.x + ox;
    const tz = PEACE_ISLAND.z + oz;
    const tree = createBlossomTree(s, v);
    tree.position.set(tx, terrainHeightAt(tx, tz) - 0.15, tz);
    group.add(tree);
  }

  // 5. Eight Musical Harmony Chimes scattered across Peace Island (shoot OR touch for pentatonic harp notes!)
  const chimeCoords: Array<[number, number]> = [
    [bg.x, bg.z + 12],
    [bg.x - 14, bg.z - 6],
    [obs.x - 12, obs.z],
    [obs.x + 12, obs.z + 6],
    [ph.x - 10, ph.z + 10],
    [-28, PEACE_ISLAND.z - 32],
    [28, PEACE_ISLAND.z - 32],
    [0, PEACE_ISLAND.z + 32],
  ];
  chimeCoords.forEach(([cx, cz], idx) => {
    const cy = walkableHeightAt(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.3, 6), stoneMat);
    pillar.position.y = 1.15;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.5, 0),
      new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0xffdf7a : 0x7ef7e6 }),
    );
    orb.position.y = 2.75;
    cg.add(pillar, orb);
    group.add(cg);
    chimes.push({ group: cg, orb, x: cx, y: cy, z: cz, cooldown: 0, noteIndex: idx });
  });

  // 6. Regenerating Peace Practice Targets on the sunlit eastern meadow (fun shooting play forever!)
  const targetSpots: Array<[number, number]> = [
    [22, PEACE_ISLAND.z + 22],
    [32, PEACE_ISLAND.z + 14],
    [28, PEACE_ISLAND.z + 30],
  ];
  for (const [tx, tz] of targetSpots) {
    const ty = walkableHeightAt(tx, tz) + 3.2;
    const tg = new THREE.Group();
    tg.position.set(tx, ty, tz);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd95e }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.08, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x62f7e0 }),
    );
    tg.add(orb, ring);
    group.add(tg);
    practiceTargets.push({ group: tg, orb, ring, x: tx, y: ty, z: tz, respawnTimer: 0, active: true });
  }

  // 7. Soaring white seabirds circling high above the 172m Abyssal Strait!
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xf7fbff, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(1.5, 0.45);
  for (let i = 0; i < 10; i++) {
    const bGroup = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.position.x = -0.7;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    rw.position.x = 0.7;
    bGroup.add(lw, rw);
    group.add(bGroup);
    birds.push({
      group: bGroup,
      leftWing: lw,
      rightWing: rw,
      cx: (i % 2 === 0 ? -1 : 1) * (20 + (i % 3) * 18),
      cz: -140 - (i % 5) * 38,
      orbitR: 22 + (i % 4) * 9,
      height: 22 + (i % 3) * 7,
      speed: 0.22 + (i % 3) * 0.06,
      phase: i * 1.3,
    });
  }

  // 8. Shimmering butterflies fluttering over Blossom Gardens & Peace Courtyard!
  const bfColors = [0xffa6d8, 0xffe47a, 0x7ef7e6, 0xfff3e0];
  const bfGeo = new THREE.PlaneGeometry(0.32, 0.24);
  for (let i = 0; i < 16; i++) {
    const matB = new THREE.MeshBasicMaterial({ color: bfColors[i % bfColors.length], side: THREE.DoubleSide });
    const bfGroup = new THREE.Group();
    const lw = new THREE.Mesh(bfGeo, matB);
    lw.position.x = -0.16;
    const rw = new THREE.Mesh(bfGeo, matB);
    rw.position.x = 0.16;
    bfGroup.add(lw, rw);
    group.add(bfGroup);
    const center = i < 8 ? bg : PEACE_ISLAND;
    butterflies.push({
      group: bfGroup,
      leftWing: lw,
      rightWing: rw,
      homeX: center.x + Math.cos(i * 1.9) * 10,
      homeY: walkableHeightAt(center.x, center.z) + 1.8 + (i % 3) * 0.7,
      homeZ: center.z + Math.sin(i * 1.9) * 10,
      radius: 4.5 + (i % 4) * 1.6,
      speed: 0.8 + (i % 3) * 0.25,
      phase: i * 0.9,
    });
  }

  return { group, observatoryRings, lighthouseBeacon, chimes, birds, butterflies, lanternBraziers, practiceTargets };
}

/** Build spinning Wind-Boost Rings along roads, 68m Skybridge, and Peace Island circuit. */
export function buildBoostRings(): { group: THREE.Group; rigs: BoostRingRig[] } {
  const group = new THREE.Group();
  const rigs: BoostRingRig[] = [];

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x5ff7e2,
    transparent: true,
    opacity: 0.85,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffdd78,
    transparent: true,
    opacity: 0.9,
  });

  for (const def of ESCAPE_BOOST_RINGS) {
    const y = walkableHeightAt(def.x, def.z) + 2.1;
    const rGroup = new THREE.Group();
    rGroup.position.set(def.x, y, def.z);
    rGroup.rotation.y = def.yaw;

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.13, 8, 28), outerMat.clone());
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.08, 6, 6), innerMat.clone());
    rGroup.add(outerRing, innerRing);

    group.add(rGroup);
    rigs.push({ id: def.id, group: rGroup, outerRing, innerRing, x: def.x, y, z: def.z, cooldown: 0 });
  }

  return { group, rigs };
}

export function createWaypointCrystal(
  x: number,
  y: number,
  z: number,
  colorInt: number,
): WaypointCrystalRig {
  const group = new THREE.Group();
  group.position.set(x, y + 1.6, z);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshBasicMaterial({ color: colorInt }),
  );
  crystal.scale.set(0.75, 1.35, 0.75);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.75 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(crystal, ring);

  return { group, crystal, x, y, z, collected: false };
}
