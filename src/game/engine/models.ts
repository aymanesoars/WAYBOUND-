import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { BRIDGE_BOUNDS, bridgeDeckHeightAt } from '../world/terrain';

export interface AdventurerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  capePivot: THREE.Group;
  headGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
}

export interface NpcRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  staffPivot: THREE.Group;
  markerDiamond: THREE.Mesh;
}

export interface ShrineRig {
  root: THREE.Group;
  crystal: THREE.Mesh;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  lightBeam: THREE.Mesh;
  brazierFlames: THREE.Mesh[];
  glowLight: THREE.PointLight;
}

export interface WayshardRig {
  root: THREE.Group;
  crystalGroup: THREE.Group;
  ring: THREE.Mesh;
  glowLight: THREE.PointLight;
}

function makeShadowDisc(tex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 20);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

/** Articulated composite third-person fantasy adventurer pivoted at bottom-center (y = 0). */
export function createAdventurerModel(textures: ProceduralTextureSet): AdventurerRig {
  const root = new THREE.Group();

  const shadowMesh = makeShadowDisc(textures.contactShadow, 0.72);
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const matTunic = new THREE.MeshStandardMaterial({ color: 0x1d5b49, roughness: 0.84, metalness: 0.04 });
  const matCream = new THREE.MeshStandardMaterial({ color: 0xd8c7a3, roughness: 0.82, metalness: 0.03 });
  const matLeather = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.68, metalness: 0.08 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xdcb466, roughness: 0.28, metalness: 0.85 });
  const matCape = new THREE.MeshStandardMaterial({ color: 0x8f2822, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xe6b48e, roughness: 0.74, metalness: 0.02 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.88, metalness: 0.02 });
  const matRelic = new THREE.MeshStandardMaterial({
    color: 0x70f0df,
    emissive: 0x1eb3a2,
    emissiveIntensity: 1.0,
    roughness: 0.2,
    metalness: 0.3,
  });

  // Legs + boots (hip pivot at y = 0.72)
  const makeLeg = (xOffset: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.72, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.42, 8), matCream);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.32, 8), matLeather);
    boot.position.y = -0.54;
    boot.castShadow = true;
    leg.add(boot);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), matLeather);
    foot.position.set(0, -0.66, 0.05);
    foot.castShadow = true;
    leg.add(foot);

    return leg;
  };

  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);

  // Tunic skirt / lower coat flared softly
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.36, 10), matTunic);
  skirt.position.y = 0.72;
  skirt.castShadow = true;
  bodyPivot.add(skirt);

  // Gold skirt hem trim
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.018, 6, 16), matGold);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.56;
  bodyPivot.add(hem);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.56, 10), matTunic);
  torso.position.y = 1.12;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Leather belt + brass buckle + glowing compass relic
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.1, 10), matLeather);
  belt.position.y = 0.89;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.04), matGold);
  buckle.position.set(0, 0.89, 0.25);
  bodyPivot.add(buckle);

  const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), matRelic);
  relic.position.set(0.24, 0.84, 0.11);
  bodyPivot.add(relic);

  // Diagonal satchel strap & leather travel pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.16), matLeather);
  pack.position.set(0, 1.16, -0.25);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 8), matCream);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.36, -0.24);
  bodyPivot.add(bedroll);

  // Collar / mantle & flowing layered cape
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.16, 10), matCape);
  mantle.position.y = 1.38;
  mantle.castShadow = true;
  bodyPivot.add(mantle);

  const capePivot = new THREE.Group();
  capePivot.position.set(0, 1.38, -0.17);
  const capeGeo = new THREE.PlaneGeometry(0.56, 0.9, 4, 6);
  const pos = capeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (0.45 - y) / 0.9; // 0 top -> 1 bottom
    pos.setX(i, pos.getX(i) * (0.72 + t * 0.45));
    pos.setZ(i, -Math.sin(t * 2.2) * 0.08 - t * 0.08);
  }
  capeGeo.computeVertexNormals();
  const capeMesh = new THREE.Mesh(capeGeo, matCape);
  capeMesh.position.y = -0.45;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);
  bodyPivot.add(capePivot);

  // Arms with shoulder pauldrons & bracers
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 1.32, 0);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), matLeather);
    pauldron.scale.set(1.1, 0.85, 1.0);
    arm.add(pauldron);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.3, 8), matTunic);
    upper.position.y = -0.16;
    upper.castShadow = true;
    arm.add(upper);

    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.24, 8), matLeather);
    bracer.position.y = -0.4;
    bracer.castShadow = true;
    arm.add(bracer);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), matSkin);
    hand.position.y = -0.54;
    arm.add(hand);

    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Arcane Pulse Blaster mounted to the adventurer's right hand (fires along +Z)
  const blaster = new THREE.Group();
  blaster.position.set(0.02, -0.5, 0.16);
  const matBlasterBody = new THREE.MeshStandardMaterial({ color: 0x263a42, roughness: 0.34, metalness: 0.72 });
  const matBlasterGlow = new THREE.MeshStandardMaterial({
    color: 0x62f7e0,
    emissive: 0x1fd9bf,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.2,
  });
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.24), matLeather);
  stock.position.set(0, -0.02, -0.04);
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.42), matBlasterBody);
  receiver.position.set(0, 0.02, 0.16);
  receiver.castShadow = true;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.38, 8), matBlasterBody);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 0.44);
  const energyCoil = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), matBlasterGlow);
  energyCoil.position.set(0, 0.04, 0.36);
  const muzzleCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), matBlasterGlow);
  muzzleCrystal.position.set(0, 0.04, 0.64);
  const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.04, 0.18), matGold);
  brassTrim.position.set(0, 0.09, 0.16);
  blaster.add(stock, receiver, barrel, energyCoil, muzzleCrystal, brassTrim);
  rightArm.add(blaster);

  bodyPivot.add(leftArm, rightArm);

  // Head + traveler hair & pointed cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10), matSkin);
  head.castShadow = true;
  headGroup.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e262b });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
  leftEye.position.set(-0.07, 0.02, 0.185);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.07;
  headGroup.add(leftEye, rightEye);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.215, 10, 8), matHair);
  hairBack.position.set(0, 0.03, -0.04);
  hairBack.scale.set(1.02, 0.96, 1.0);
  headGroup.add(hairBack);

  const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.11, 10), matTunic);
  capBrim.position.set(0, 0.12, -0.01);
  capBrim.rotation.x = -0.14;
  headGroup.add(capBrim);

  const capTail = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 8), matTunic);
  capTail.position.set(0, 0.21, -0.22);
  capTail.rotation.x = -1.18;
  capTail.castShadow = true;
  headGroup.add(capTail);

  bodyPivot.add(headGroup);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    capePivot,
    headGroup,
    shadowMesh,
  };
}

/** Elder Rowan sage NPC with indigo robe, wide-brim hat, beard, and lantern staff. */
export function createNpcModel(textures: ProceduralTextureSet): NpcRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(textures.contactShadow, 0.85));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const matRobe = new THREE.MeshStandardMaterial({ color: 0x354d69, roughness: 0.8, metalness: 0.05 });
  const matShawl = new THREE.MeshStandardMaterial({ color: 0xc9b489, roughness: 0.84, metalness: 0.02 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xd9b15f, roughness: 0.28, metalness: 0.82 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xe6baa0, roughness: 0.72, metalness: 0.02 });
  const matBeard = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.88, metalness: 0.01 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x5d402a, roughness: 0.78, map: textures.woodMap });
  const matLantern = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xf4a742,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 1.38, 12), matRobe);
  robe.position.y = 0.69;
  robe.castShadow = true;
  bodyPivot.add(robe);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.025, 6, 16), matGold);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.14;
  bodyPivot.add(trim);

  const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.37, 0.34, 10), matShawl);
  shawl.position.y = 1.24;
  shawl.castShadow = true;
  bodyPivot.add(shawl);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), matSkin);
  head.position.y = 1.56;
  head.castShadow = true;
  bodyPivot.add(head);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 8), matBeard);
  beard.rotation.x = Math.PI;
  beard.position.set(0, 1.35, 0.14);
  bodyPivot.add(beard);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 14), matRobe);
  hatBrim.position.y = 1.72;
  hatBrim.castShadow = true;
  bodyPivot.add(hatBrim);

  const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.42, 10), matRobe);
  hatCrown.position.y = 1.93;
  hatCrown.rotation.z = -0.06;
  hatCrown.castShadow = true;
  bodyPivot.add(hatCrown);

  // Staff holding a warm lantern
  const staffPivot = new THREE.Group();
  staffPivot.position.set(0.42, 0, 0.15);
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.95, 7), matWood);
  staff.position.y = 0.975;
  staff.castShadow = true;
  staffPivot.add(staff);

  const crook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12, Math.PI * 1.2), matWood);
  crook.position.set(0.09, 1.95, 0);
  staffPivot.add(crook);

  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), matLantern);
  lantern.position.set(0.18, 1.78, 0);
  staffPivot.add(lantern);

  bodyPivot.add(staffPivot);

  // Floating subtle quest marker diamond above Elder
  const markerDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf7d678,
      emissive: 0xe2a83c,
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.5,
    }),
  );
  markerDiamond.position.set(0, 2.75, 0);
  root.add(markerDiamond);

  return { root, bodyPivot, staffPivot, markerDiamond };
}

/** Towering Sunstone Shrine landmark placed on the northern bluff (vista focal anchor). */
export function createShrineModel(textures: ProceduralTextureSet): ShrineRig {
  const root = new THREE.Group();

  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.86,
    metalness: 0.06,
  });
  const matDarkStone = new THREE.MeshStandardMaterial({
    color: 0x767a74,
    bumpMap: textures.stoneBump,
    bumpScale: 0.05,
    roughness: 0.82,
    metalness: 0.1,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xd9b061,
    roughness: 0.26,
    metalness: 0.88,
  });
  const matCrystal = new THREE.MeshStandardMaterial({
    color: 0x6ce8dc,
    emissive: 0x26b6ac,
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.25,
  });
  const matFlame = new THREE.MeshBasicMaterial({ color: 0xffc864 });

  // Multi-tiered octagonal dais
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.4, 0.7, 8), matStone);
  base1.position.y = 0.35;
  base1.receiveShadow = true;
  base1.castShadow = true;
  root.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.55, 8), matStone);
  base2.position.y = 0.96;
  base2.receiveShadow = true;
  base2.castShadow = true;
  root.add(base2);

  // Brass compass inlay ring flush above dais
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.08, 6, 32), matBrass);
  inlay.rotation.x = Math.PI / 2;
  inlay.position.y = 1.25;
  root.add(inlay);

  // Central altar pedestal
  const altar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 1.5, 8), matDarkStone);
  altar.position.y = 1.95;
  altar.castShadow = true;
  altar.receiveShadow = true;
  root.add(altar);

  const altarCap = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.15, 0.26, 8), matBrass);
  altarCap.position.y = 2.75;
  root.add(altarCap);

  // 4 towering carved rune pillars forming an iconic grounded temple crown
  for (let i = 0; i < 4; i++) {
    const angle = i * (Math.PI * 0.5); // Cardinal positions so arch seats cleanly on East/West pillars!
    const px = Math.cos(angle) * 4.4;
    const pz = Math.sin(angle) * 4.4;
    const isArchSupport = i === 0 || i === 2;
    const height = isArchSupport ? 8.0 : 6.4;

    const pillar = new THREE.Group();
    pillar.position.set(px, 0.45, pz);
    pillar.rotation.y = -angle;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.5), matDarkStone);
    plinth.position.y = 0.55;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    pillar.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.66, height, 6), matStone);
    shaft.position.y = height * 0.5 + 1.0;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pillar.add(shaft);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 6), matBrass);
    band.position.y = height * 0.6 + 1.0;
    pillar.add(band);

    const capital = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 1.42), matDarkStone);
    capital.position.y = height + 1.15;
    capital.castShadow = true;
    pillar.add(capital);

    if (!isArchSupport) {
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.2, 6), matDarkStone);
      finial.position.y = height + 1.9;
      finial.castShadow = true;
      pillar.add(finial);
    }

    root.add(pillar);
  }

  // Grand stone arch seated directly onto the East & West pillar capitals
  const archSpan = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.54, 8, 24, Math.PI), matStone);
  archSpan.position.set(0, 9.55, 0);
  archSpan.castShadow = true;
  root.add(archSpan);

  // Ornamental keystone medallion atop the arch
  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), matBrass);
  keystone.position.set(0, 14.0, 0);
  root.add(keystone);

  // Floating Sunstone crystal & spinning brass armillary rings
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), matCrystal);
  crystal.scale.set(0.85, 1.75, 0.85);
  crystal.position.y = 5.4;
  root.add(crystal);

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.09, 8, 36), matBrass);
  ringOuter.position.y = 5.4;
  root.add(ringOuter);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.07, 8, 32), matBrass);
  ringInner.position.y = 5.4;
  ringInner.rotation.x = Math.PI / 3;
  root.add(ringInner);

  // Subtle vertical light beam column (brightens dramatically when awakened)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lightBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.9, 28, 14, 1, true), beamMat);
  lightBeam.position.y = 16;
  root.add(lightBeam);

  // Flanking warm braziers near the front steps
  const brazierFlames: THREE.Mesh[] = [];
  for (const sx of [-2.9, 2.9]) {
    const bowl = new THREE.Group();
    bowl.position.set(sx, 0, 5.2);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.15, 6), matDarkStone);
    ped.position.y = 0.58;
    ped.castShadow = true;
    bowl.add(ped);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.34, 0.34, 8), matBrass);
    basin.position.y = 1.25;
    bowl.add(basin);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), matFlame);
    flame.position.y = 1.72;
    bowl.add(flame);
    brazierFlames.push(flame);
    root.add(bowl);
  }

  const glowLight = new THREE.PointLight(0x88f0e2, 2.2, 22, 1.5);
  glowLight.position.set(0, 5.8, 0);
  root.add(glowLight);

  return {
    root,
    crystal,
    ringOuter,
    ringInner,
    lightBeam,
    brazierFlames,
    glowLight,
  };
}

/** Collectible Wayshard pedestal with floating golden-teal crystal and brass halo. */
export function createWayshardModel(textures: ProceduralTextureSet): WayshardRig {
  const root = new THREE.Group();
  root.add(makeShadowDisc(textures.contactShadow, 1.25));

  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.04,
    roughness: 0.85,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xe3bd6a,
    roughness: 0.25,
    metalness: 0.85,
  });
  const matCrystal = new THREE.MeshStandardMaterial({
    color: 0xffe885,
    emissive: 0xf4a836,
    emissiveIntensity: 1.05,
    roughness: 0.14,
    metalness: 0.28,
  });

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 0.36, 6), matStone);
  pedBase.position.y = 0.18;
  pedBase.castShadow = true;
  pedBase.receiveShadow = true;
  root.add(pedBase);

  const pedColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.54, 0.72, 6), matStone);
  pedColumn.position.y = 0.7;
  pedColumn.castShadow = true;
  root.add(pedColumn);

  const pedRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 18), matBrass);
  pedRim.rotation.x = Math.PI / 2;
  pedRim.position.y = 1.06;
  root.add(pedRim);

  const crystalGroup = new THREE.Group();
  crystalGroup.position.y = 1.85;

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), matCrystal);
  core.scale.set(0.72, 1.55, 0.72);
  crystalGroup.add(core);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.04, 6, 24), matBrass);
  ring.rotation.x = Math.PI * 0.35;
  crystalGroup.add(ring);

  root.add(crystalGroup);

  const glowLight = new THREE.PointLight(0xffcb66, 2.0, 12, 1.6);
  glowLight.position.y = 2.0;
  root.add(glowLight);

  return { root, crystalGroup, ring, glowLight };
}

/** Composite arched timber & stone bridge spanning the crystal stream cleanly. */
export function createBridgeModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.position.set(BRIDGE_BOUNDS.x, 0, BRIDGE_BOUNDS.z);

  const matWood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.04,
    roughness: 0.84,
  });
  const matDarkWood = new THREE.MeshStandardMaterial({
    color: 0x5c412c,
    roughness: 0.88,
  });
  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.86,
  });
  const matLantern = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xf4a63a,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  // Stone abutments anchored into both banks
  for (const sz of [-1, 1]) {
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 2.3), matStone);
    abutment.position.set(0, 0.35, sz * (BRIDGE_BOUNDS.halfLength - 0.5));
    abutment.receiveShadow = true;
    abutment.castShadow = true;
    group.add(abutment);
  }

  // Curved plank deck matching exact bridgeDeckHeightAt math
  const planks = 22;
  const deckLen = BRIDGE_BOUNDS.halfLength * 2;
  for (let i = 0; i <= planks; i++) {
    const t = i / planks;
    const localZ = -BRIDGE_BOUNDS.halfLength + t * deckLen;
    const worldZ = BRIDGE_BOUNDS.z + localZ;
    const y = bridgeDeckHeightAt(worldZ);
    const nextY = bridgeDeckHeightAt(worldZ + 0.2);
    const slope = Math.atan2(nextY - y, 0.2);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_BOUNDS.halfWidth * 2, 0.22, 0.62), matWood);
    plank.position.set(0, y - 0.1, localZ);
    plank.rotation.x = -slope;
    plank.receiveShadow = true;
    plank.castShadow = true;
    group.add(plank);
  }

  // Side support arch beams, posts, and guard rails
  const postSteps = 6;
  for (const sx of [-1, 1]) {
    const xPos = sx * (BRIDGE_BOUNDS.halfWidth - 0.16);
    for (let i = 0; i <= postSteps; i++) {
      const localZ = -BRIDGE_BOUNDS.halfLength + (i / postSteps) * deckLen;
      const y = bridgeDeckHeightAt(BRIDGE_BOUNDS.z + localZ);
      const isEnd = i === 0 || i === postSteps;

      const post = new THREE.Mesh(
        new THREE.BoxGeometry(isEnd ? 0.3 : 0.2, isEnd ? 1.75 : 1.12, isEnd ? 0.3 : 0.2),
        isEnd ? matStone : matDarkWood,
      );
      post.position.set(xPos, y + (isEnd ? 0.85 : 0.56), localZ);
      post.castShadow = true;
      group.add(post);

      if (isEnd) {
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), matLantern);
        cap.position.set(xPos, y + 1.9, localZ);
        group.add(cap);
      }

      if (i < postSteps) {
        const nextZ = -BRIDGE_BOUNDS.halfLength + ((i + 1) / postSteps) * deckLen;
        const nextY = bridgeDeckHeightAt(BRIDGE_BOUNDS.z + nextZ);
        const segLen = Math.hypot(nextZ - localZ, nextY - y);
        const angle = Math.atan2(nextY - y, nextZ - localZ);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, segLen + 0.08), matDarkWood);
        rail.position.set(xPos, (y + nextY) * 0.5 + 0.92, (localZ + nextZ) * 0.5);
        rail.rotation.x = -angle;
        rail.castShadow = true;
        group.add(rail);

        const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, segLen + 0.08), matDarkWood);
        lowerRail.position.set(xPos, (y + nextY) * 0.5 + 0.45, (localZ + nextZ) * 0.5);
        lowerRail.rotation.x = -angle;
        group.add(lowerRail);
      }
    }
  }

  return group;
}

/** Ruined stone arch for the eastern sunlit terrace landmark. */
export function createRuinArchModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.87,
  });

  for (const sx of [-3.2, 3.2]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 1.7), matStone);
    base.position.set(sx, 0.42, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const col = new THREE.Mesh(new THREE.BoxGeometry(1.25, 4.9, 1.25), matStone);
    col.position.set(sx, 3.1, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.1, 1.1, 1.55), matStone);
  lintel.position.set(0, 5.95, 0);
  lintel.rotation.z = -0.025;
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  const archCurve = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.48, 7, 16, Math.PI), matStone);
  archCurve.position.set(0, 6.2, 0);
  archCurve.castShadow = true;
  group.add(archCurve);

  // Scattered fallen pillar drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 1.6, 8), matStone);
  drum.position.set(4.9, 0.48, 2.3);
  drum.rotation.z = Math.PI / 2 - 0.12;
  drum.rotation.y = 0.6;
  drum.castShadow = true;
  group.add(drum);

  return group;
}

/** Trailside wooden lantern post guiding the player naturally along roads. */
export function createLanternPostModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const matWood = new THREE.MeshStandardMaterial({ color: 0x5c3e26, map: textures.woodMap, roughness: 0.85 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x3b4042, roughness: 0.42, metalness: 0.72 });
  const matGlow = new THREE.MeshStandardMaterial({
    color: 0xffeba8,
    emissive: 0xf4a836,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.1, 7), matWood);
  post.position.y = 1.55;
  post.castShadow = true;
  group.add(post);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.12), matWood);
  arm.position.set(0.32, 2.95, 0);
  arm.castShadow = true;
  group.add(arm);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), matMetal);
  cap.position.set(0.62, 2.75, 0);
  group.add(cap);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), matGlow);
  lamp.position.set(0.62, 2.52, 0);
  group.add(lamp);

  return group;
}

/** Carved wooden crossroads signpost with directional planks. */
export function createSignpostModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const matWood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, roughness: 0.85 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x543824, roughness: 0.88 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.45, 7), matDark);
  post.position.y = 1.225;
  post.castShadow = true;
  group.add(post);

  const makeArrow = (y: number, rotY: number) => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.08), matWood);
    board.position.set(Math.cos(rotY) * 0.28, y, -Math.sin(rotY) * 0.28);
    board.rotation.y = rotY;
    board.castShadow = true;
    group.add(board);
  };

  makeArrow(2.05, Math.PI * 0.5); // North -> Shrine
  makeArrow(1.72, Math.PI * 0.92); // West -> Grove / Riverbank
  makeArrow(1.4, -0.15); // East -> Ruins

  return group;
}

/** Tall stone cliff watchtower for Stormwatch Spire with timber balcony & spinning vane. */
export function createWatchtowerModel(textures: ProceduralTextureSet): { group: THREE.Group; vane: THREE.Group } {
  const group = new THREE.Group();
  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.88,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x67462b,
    map: textures.woodMap,
    roughness: 0.86,
  });
  const matRoof = new THREE.MeshStandardMaterial({ color: 0x344c63, roughness: 0.72, metalness: 0.14 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xe2ba64, roughness: 0.28, metalness: 0.85 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 1.5, 8), matStone);
  base.position.y = 0.75;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 9.2, 8), matStone);
  shaft.position.y = 5.9;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 2.65, 0.75, 8), matWood);
  deck.position.y = 10.6;
  deck.castShadow = true;
  group.add(deck);

  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.7, 0.28), matWood);
    p.position.set(Math.cos(a) * 2.35, 12.1, Math.sin(a) * 2.35);
    p.castShadow = true;
    group.add(p);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 3.2, 8), matRoof);
  roof.position.y = 14.9;
  roof.castShadow = true;
  group.add(roof);

  const vane = new THREE.Group();
  vane.position.y = 16.9;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.5, 6), matBrass);
  vane.add(mast);
  const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.08), matBrass);
  arrow.position.y = 0.45;
  vane.add(arrow);
  group.add(vane);

  return { group, vane };
}

/** Coastal wooden pier & moored boat for Tidewater Docks. */
export function createDockModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const matWood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.04,
    roughness: 0.85,
  });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x513621, roughness: 0.9 });
  const matCloth = new THREE.MeshStandardMaterial({ color: 0xe6d9be, roughness: 0.82 });
  const matLantern = new THREE.MeshStandardMaterial({
    color: 0xffeba8,
    emissive: 0xf4a836,
    emissiveIntensity: 1.5,
  });

  // Main pier extending east over coastal water
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.36, 4.4), matWood);
  deck.position.set(6.5, 0.3, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  for (const px of [2.2, 5.5, 8.8, 11.2]) {
    for (const pz of [-1.85, 1.85]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 7), matDark);
      pile.position.set(px, -0.5, pz);
      pile.castShadow = true;
      group.add(pile);
    }
  }

  // Dockside lamp post
  const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 6), matDark);
  lPost.position.set(10.8, 1.7, -1.75);
  group.add(lPost);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.28), matLantern);
  lamp.position.set(10.8, 3.2, -1.75);
  group.add(lamp);

  // Supply crates on dock corner
  const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), matWood);
  crate1.position.set(2.4, 0.88, -1.2);
  crate1.castShadow = true;
  group.add(crate1);

  const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.68), matDark);
  crate2.position.set(3.2, 0.78, -1.4);
  crate2.rotation.y = 0.4;
  group.add(crate2);

  // Moored wooden skiff beside the pier
  const boat = new THREE.Group();
  boat.position.set(8.6, -1.05, 4.1);
  boat.rotation.y = 0.25;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.68, 1.55), matDark);
  boat.add(hull);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 1.4), matWood);
  bench.position.y = 0.25;
  boat.add(bench);
  const sail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 4), matCloth);
  sail.position.set(-0.7, 1.15, 0);
  sail.scale.set(0.35, 1, 1);
  boat.add(sail);
  group.add(boat);

  return group;
}

/** Grand northern Crown Citadel sanctuary with twin spires & golden beacon ring. */
export function createCitadelModel(textures: ProceduralTextureSet): {
  group: THREE.Group;
  beaconRing: THREE.Mesh;
  coreCrystal: THREE.Mesh;
} {
  const group = new THREE.Group();
  const matStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.84,
  });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x5c6368, roughness: 0.82 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xe6be63, roughness: 0.25, metalness: 0.88 });
  const matBeacon = new THREE.MeshStandardMaterial({
    color: 0xfff0a4,
    emissive: 0xf4b63c,
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.2, 1.0, 10), matStone);
  dais.position.y = 0.5;
  dais.receiveShadow = true;
  dais.castShadow = true;
  group.add(dais);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 0.8, 10), matDark);
  upper.position.y = 1.4;
  upper.receiveShadow = true;
  group.add(upper);

  for (const sx of [-5.2, 5.2]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.65, 11.4, 8), matStone);
    tower.position.set(sx, 6.2, -1.8);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.42, 8), matGold);
    band.position.set(sx, 9.6, -1.8);
    group.add(band);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.45, 3.8, 8), matDark);
    spire.position.set(sx, 13.7, -1.8);
    spire.castShadow = true;
    group.add(spire);
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.4, 4.6, 1.4), matStone);
  backWall.position.set(0, 3.2, -4.6);
  backWall.castShadow = true;
  group.add(backWall);

  const arch = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.62, 8, 26, Math.PI), matStone);
  arch.position.set(0, 11.5, -1.8);
  arch.castShadow = true;
  group.add(arch);

  const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), matBeacon);
  coreCrystal.scale.set(0.8, 1.8, 0.8);
  coreCrystal.position.set(0, 6.2, 0);
  group.add(coreCrystal);

  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 36), matGold);
  beaconRing.position.set(0, 6.2, 0);
  group.add(beaconRing);

  return { group, beaconRing, coreCrystal };
}

/** Gnarled thorny arch marking the risky Briar Ravine pass. */
export function createBriarArchModel(): THREE.Group {
  const group = new THREE.Group();
  const matThorn = new THREE.MeshStandardMaterial({ color: 0x452d26, roughness: 0.94, flatShading: true });
  const matGlow = new THREE.MeshStandardMaterial({
    color: 0xf48b5e,
    emissive: 0xc94828,
    emissiveIntensity: 0.85,
    roughness: 0.45,
  });

  for (const sx of [-3.6, 3.6]) {
    const trunk = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.2, 6), matThorn);
    trunk.position.set(sx, 2.3, 0);
    trunk.rotation.z = sx > 0 ? 0.25 : -0.25;
    trunk.castShadow = true;
    group.add(trunk);
  }
  const crown = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.34, 6, 16, Math.PI), matThorn);
  crown.position.y = 4.2;
  group.add(crown);

  for (let i = 0; i < 3; i++) {
    const spore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), matGlow);
    spore.position.set((i - 1) * 2.1, 6.2 - Math.abs(i - 1) * 0.8, 0.3);
    group.add(spore);
  }
  return group;
}

/** Glowing expedition target beacon hovering above the current goal landmark. */
export function createDestinationBeacon(): { group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh } {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.14, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd973, transparent: true, opacity: 0.88 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.35;
  group.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 1.5, 24, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beam.position.y = 12;
  group.add(beam);

  return { group, ring, beam };
}

export interface RobotRig {
  root: THREE.Group;
  chassis: THREE.Group;
  visor: THREE.Mesh;
  coreEye: THREE.Mesh;
  coreEyeMat: THREE.MeshStandardMaterial;
  leftPauldron: THREE.Group;
  rightPauldron: THREE.Group;
  thrusterGlow: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  visorMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
}

/** Articulated floating Iron Sentinel / Shrine Warden construct with glowing Weak-Point Core Eye. */
export function createRobotModel(textures: ProceduralTextureSet, isBoss = false): RobotRig {
  const s = isBoss ? 1.55 : 1.0;
  const root = new THREE.Group();

  const shadowMesh = makeShadowDisc(textures.contactShadow, 1.05 * s);
  root.add(shadowMesh);

  const chassis = new THREE.Group();
  chassis.position.y = 1.65 * s;
  chassis.scale.setScalar(s);
  root.add(chassis);

  const armorMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0x3b2833 : 0x45535c,
    roughness: 0.36,
    metalness: 0.72,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xe0aa4c : 0x7c8e99,
    roughness: 0.28,
    metalness: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e262b, roughness: 0.55, metalness: 0.6 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xff4938 : 0xff6e4a,
    emissive: isBoss ? 0xe62010 : 0xd93818,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const coreEyeMat = new THREE.MeshStandardMaterial({
    color: 0xffe67a,
    emissive: 0xffb72e,
    emissiveIntensity: 2.6,
    roughness: 0.12,
    metalness: 0.25,
  });

  // Core armored torso
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 1), armorMat);
  core.scale.set(1.08, 1.15, 0.92);
  core.castShadow = true;
  chassis.add(core);

  // Chest belt & reactor ring
  const chestBand = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.56, 0.22, 8), trimMat);
  chestBand.position.y = -0.18;
  chassis.add(chestBand);

  // Glowing visor slot facing +Z
  const eyeSocket = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.26, 0.22), darkMat);
  eyeSocket.position.set(0, 0.18, 0.56);
  chassis.add(eyeSocket);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.08), visorMat);
  visor.position.set(0, 0.18, 0.66);
  chassis.add(visor);

  // High-contrast gold precision Weak-Point Core Eye (2× critical hit / 4× charged!)
  const coreEye = new THREE.Mesh(new THREE.OctahedronGeometry(isBoss ? 0.27 : 0.22, 0), coreEyeMat);
  coreEye.position.set(0, 0.18, 0.78);
  coreEye.userData.isWeakPoint = true;
  chassis.add(coreEye);

  // Thin halo frame around weak-point to read cleanly at aiming distance
  const eyeFrame = new THREE.Mesh(new THREE.TorusGeometry(isBoss ? 0.34 : 0.28, 0.025, 6, 16), trimMat);
  eyeFrame.position.set(0, 0.18, 0.74);
  chassis.add(eyeFrame);

  // Antennae / crown fins
  for (const sx of [-0.36, 0.36]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, isBoss ? 0.68 : 0.42, 5), trimMat);
    fin.position.set(sx, 0.78, -0.05);
    fin.rotation.z = sx > 0 ? -0.3 : 0.3;
    chassis.add(fin);
  }
  if (isBoss) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 18), trimMat);
    halo.position.set(0, 0.52, -0.2);
    chassis.add(halo);
  }

  // Hovering articulated cannon pauldrons
  const makePauldron = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.96, 0.08, 0);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.66, 0.62), armorMat);
    shield.castShadow = true;
    g.add(shield);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.78, 8), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(side * 0.08, -0.06, 0.38);
    g.add(cannon);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), visorMat);
    tip.position.set(side * 0.08, -0.06, 0.76);
    g.add(tip);

    return g;
  };

  const leftPauldron = makePauldron(-1);
  const rightPauldron = makePauldron(1);
  chassis.add(leftPauldron, rightPauldron);

  // Lower hover thruster cone + glow core
  const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.58, 8), darkMat);
  thruster.rotation.x = Math.PI;
  thruster.position.y = -0.88;
  chassis.add(thruster);

  const thrusterGlow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), visorMat);
  thrusterGlow.rotation.x = Math.PI;
  thrusterGlow.position.y = -1.16;
  chassis.add(thrusterGlow);

  return {
    root,
    chassis,
    visor,
    coreEye,
    coreEyeMat,
    leftPauldron,
    rightPauldron,
    thrusterGlow,
    shadowMesh,
    visorMat,
    armorMat,
  };
}

export interface SkyBeaconTargetRig {
  root: THREE.Group;
  discGroup: THREE.Group;
  bullseye: THREE.Mesh;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
  tether: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

/** Grounded carved-stone Bridge Seal Altar locking the Grand Skybridge (shoot crystal or press [E]). */
export function createSkyBeaconTargetModel(_elevation: number): SkyBeaconTargetRig {
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x454249,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a45a,
    roughness: 0.34,
    metalness: 0.72,
  });

  // Wide grounded two-tier basalt altar base
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.48, 0.42, 6), stoneMat);
  baseLower.position.y = 0.21;
  baseLower.castShadow = true;
  baseLower.receiveShadow = true;
  root.add(baseLower);

  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.08, 0.46, 6), stoneMat);
  baseUpper.position.y = 0.65;
  baseUpper.castShadow = true;
  baseUpper.receiveShadow = true;
  root.add(baseUpper);

  const brassCollar = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.055, 6, 18), trimMat);
  brassCollar.rotation.x = Math.PI * 0.5;
  brassCollar.position.y = 0.9;
  root.add(brassCollar);

  // Three curved obsidian stone claws cradling the sealing crystal
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.28), stoneMat);
    claw.position.set(Math.cos(ang) * 0.62, 1.45, Math.sin(ang) * 0.62);
    claw.rotation.y = -ang;
    claw.rotation.z = 0.26;
    claw.castShadow = true;
    root.add(claw);
  }

  // Floating sealing crystal (amber-red while locked, shifts cyan-gold when unsealed!)
  const discGroup = new THREE.Group();
  discGroup.position.y = 1.95;
  root.add(discGroup);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xff6e42,
    emissive: 0xd93c1e,
    emissiveIntensity: 1.85,
    roughness: 0.16,
    metalness: 0.24,
  });

  const bullseye = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), mat);
  bullseye.scale.set(0.82, 1.48, 0.82);
  bullseye.userData.isBeaconTarget = true;
  discGroup.add(bullseye);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 8, 24), mat);
  ring.rotation.x = Math.PI * 0.35;
  discGroup.add(ring);

  // Soft vertical aura pillar that rises once unsealed
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.42, 14, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x62f7e0,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.position.y = 8.2;
  beam.visible = false;
  root.add(beam);

  // Luminous tether beam pointing toward the sealed Crown Gate (positioned dynamically in engine)
  const tether = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 1, 6, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x62f7e0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  tether.visible = false;
  root.add(tether);

  return { root, discGroup, bullseye, ring, beam, tether, mat };
}

