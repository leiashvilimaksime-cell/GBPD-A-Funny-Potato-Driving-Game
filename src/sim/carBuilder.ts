import * as THREE from 'three';
import { getCarSpec } from './config';
import { ProceduralTextures } from './textures';
import { CarId, CarTuning } from './types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivots: THREE.Group[]; // [FL, FR, RL, RR] steer pivots
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR] spin meshes
  wheelCambers: THREE.Group[]; // [FL, FR, RL, RR] camber tilt groups
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  hoodPivot: THREE.Group;
  trunkPivot: THREE.Group;
  nitroFlames: THREE.Mesh[];
  paintMat: THREE.MeshPhysicalMaterial;
  wheelMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  brakelightMat: THREE.MeshStandardMaterial;
  leftSignalMat: THREE.MeshStandardMaterial;
  rightSignalMat: THREE.MeshStandardMaterial;
  spoilerGroup: THREE.Group;
  underglowMesh: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
  headlightBeams: THREE.SpotLight[];
  carId: CarId;
  applyTuning: (tuning: CarTuning) => void;
  setLights: (
    headlights: boolean,
    braking: boolean,
    leftSignal: boolean,
    rightSignal: boolean,
    night: boolean,
    blinkOn: boolean
  ) => void;
  setOpenables: (doorsOpen: boolean, hoodOpen: boolean, trunkOpen: boolean, dt: number) => void;
  setNitroVisual: (active: boolean, time: number) => void;
  setBrakeHeat: (heat: number) => void;
  setBackfire: (active: boolean) => void;
  dispose: () => void;
}

export function buildCarRig(
  carId: CarId,
  tuning: CarTuning,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  isShowroomDisplay = false
): CarRig {
  const spec = getCarSpec(carId);
  const arch = spec.archetype;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Authentic next-gen dual-layer metallic clearcoat automotive paint
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tuning.paintHex),
      metalness: 0.72,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      iridescence: 0.12,
      iridescenceIOR: 1.32,
      envMapIntensity: 2.1,
    })
  );

  // Real woven diagonal carbon fiber aero material
  const carbonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.carbonWeave,
      bumpMap: textures.carbonBump,
      bumpScale: 0.015,
      color: 0xffffff,
      metalness: 0.42,
      roughness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.6,
    })
  );

  const matteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x12151a,
      roughness: 0.82,
      metalness: 0.14,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.05,
      metalness: 0.98,
      envMapIntensity: 2.0,
    })
  );

  const wheelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(tuning.wheelHex),
      roughness: 0.14,
      metalness: 0.94,
      envMapIntensity: 1.85,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread,
      bumpMap: textures.tireBump,
      bumpScale: 0.03,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.05,
    })
  );

  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaab2be,
      emissive: 0xff4500,
      emissiveIntensity: 0.0,
      roughness: 0.22,
      metalness: 0.9,
      envMapIntensity: 1.5,
    })
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: arch === 'spyder' || arch === 'gt' ? 0xf59e0b : 0xe11d2f,
      roughness: 0.18,
      metalness: 0.56,
    })
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x070d18,
      roughness: 0.02,
      metalness: 0.38,
      transparent: true,
      opacity: Math.max(0.46, tuning.tintOpacity),
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 1.0,
      envMapIntensity: 2.3,
    })
  );

  const interiorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2129,
      roughness: 0.86,
    })
  );

  const seatAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: arch === 'spyder' ? 0x8c2323 : arch === 'pickup' ? 0x5c3c24 : 0x2b323e,
      roughness: 0.72,
    })
  );

  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      roughness: 0.15,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfff7d6,
      emissiveIntensity: 1.4,
      roughness: 0.08,
    })
  );

  const drlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    })
  );

  const brakelightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );

  const leftSignalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
      roughness: 0.2,
    })
  );

  const rightSignalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
      roughness: 0.2,
    })
  );

  // Soft contact shadow directly under car
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.22));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.carShadow,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.032;
  root.add(shadowPlane);

  // Neon underglow plane
  const underglowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 1.68, spec.length * 1.34));
  const underglowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.underglow,
      color: tuning.underglowHex ? new THREE.Color(tuning.underglowHex) : 0x06b6d4,
      transparent: true,
      opacity: tuning.underglowHex ? 0.72 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
  underglowMesh.rotation.x = -Math.PI / 2;
  underglowMesh.position.y = 0.045;
  underglowMesh.visible = Boolean(tuning.underglowHex);
  root.add(underglowMesh);

  // ------------------------------------------------------------------
  // 1. SCULPTED SIDE-PROFILE EXTRUDED CHASSIS (7 DISTINCT ARCHETYPES!)
  // Convention: Car faces -Z (front at -length/2, rear at +length/2)
  // Shape authored X = front (-L/2)..rear (+L/2), rotated Y = -PI/2
  // ------------------------------------------------------------------
  const bodyW = spec.width * 0.86;
  const frontZ = -spec.length * 0.5;
  const rearZ = spec.length * 0.5;
  const baseBottom = spec.wheelRadius * 0.56;
  const beltY = baseBottom + spec.bodyHeight * 0.96;

  const sideProfile = new THREE.Shape();
  if (arch === 'gt') {
    sideProfile.moveTo(frontZ + 0.08, baseBottom - 0.02);
    sideProfile.lineTo(frontZ - 0.04, baseBottom + 0.2);
    sideProfile.quadraticCurveTo(frontZ + 0.22, baseBottom + 0.5, frontZ + 0.92, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.48, beltY + 0.44);
    sideProfile.quadraticCurveTo(0.25, beltY + 0.5, rearZ - 0.95, beltY + 0.14);
    sideProfile.lineTo(rearZ - 0.1, beltY + 0.08);
    sideProfile.lineTo(rearZ, baseBottom + 0.46);
    sideProfile.lineTo(rearZ - 0.18, baseBottom - 0.02);
  } else if (arch === 'spyder') {
    // Low open-top exotic roadster with swept rear deck humps
    sideProfile.moveTo(frontZ + 0.08, baseBottom - 0.02);
    sideProfile.lineTo(frontZ - 0.06, baseBottom + 0.22);
    sideProfile.quadraticCurveTo(frontZ + 0.24, baseBottom + 0.52, frontZ + 0.96, beltY + 0.02);
    sideProfile.lineTo(frontZ + 1.38, beltY + 0.36); // raked windshield frame
    sideProfile.lineTo(frontZ + 1.46, beltY + 0.08); // open cockpit drop!
    sideProfile.lineTo(rearZ - 1.35, beltY + 0.08);
    sideProfile.lineTo(rearZ - 0.9, beltY + 0.24); // speedster rear cowls
    sideProfile.lineTo(rearZ - 0.1, beltY + 0.06);
    sideProfile.lineTo(rearZ, baseBottom + 0.44);
    sideProfile.lineTo(rearZ - 0.16, baseBottom - 0.02);
  } else if (arch === 'suv') {
    sideProfile.moveTo(frontZ + 0.04, baseBottom + 0.04);
    sideProfile.lineTo(frontZ, baseBottom + 0.68);
    sideProfile.quadraticCurveTo(frontZ + 0.08, beltY + 0.02, frontZ + 0.35, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.24, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.56, beltY + 0.66);
    sideProfile.lineTo(rearZ - 0.18, beltY + 0.66);
    sideProfile.quadraticCurveTo(rearZ, beltY + 0.64, rearZ, beltY + 0.4);
    sideProfile.lineTo(rearZ, baseBottom + 0.04);
  } else if (arch === 'pickup') {
    // Crew-cab lifted 4x4 pickup with flat open cargo bed
    sideProfile.moveTo(frontZ + 0.04, baseBottom + 0.08);
    sideProfile.lineTo(frontZ, baseBottom + 0.68);
    sideProfile.quadraticCurveTo(frontZ + 0.1, beltY + 0.02, frontZ + 0.42, beltY + 0.05);
    sideProfile.lineTo(frontZ + 1.36, beltY + 0.05);
    sideProfile.lineTo(frontZ + 1.72, beltY + 0.66);
    sideProfile.lineTo(rearZ - 1.78, beltY + 0.66);
    sideProfile.lineTo(rearZ - 1.7, beltY + 0.02); // drop down to truck bed rails
    sideProfile.lineTo(rearZ - 0.04, beltY + 0.02);
    sideProfile.lineTo(rearZ, baseBottom + 0.1);
  } else if (arch === 'hatch') {
    // Sporty compact hot hatch
    sideProfile.moveTo(frontZ + 0.06, baseBottom);
    sideProfile.lineTo(frontZ, baseBottom + 0.38);
    sideProfile.quadraticCurveTo(frontZ + 0.18, beltY + 0.02, frontZ + 0.85, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.38, beltY + 0.56);
    sideProfile.lineTo(rearZ - 0.42, beltY + 0.56);
    sideProfile.quadraticCurveTo(rearZ - 0.08, beltY + 0.44, rearZ, beltY - 0.02);
    sideProfile.lineTo(rearZ - 0.04, baseBottom);
  } else if (arch === 'sedan') {
    sideProfile.moveTo(frontZ + 0.06, baseBottom);
    sideProfile.lineTo(frontZ, baseBottom + 0.38);
    sideProfile.quadraticCurveTo(frontZ + 0.2, beltY, frontZ + 1.0, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.62, beltY + 0.52);
    sideProfile.lineTo(rearZ - 1.18, beltY + 0.52);
    sideProfile.lineTo(rearZ - 0.66, beltY + 0.06);
    sideProfile.lineTo(rearZ - 0.06, beltY + 0.02);
    sideProfile.lineTo(rearZ, baseBottom + 0.06);
  } else {
    // Street sport coupe / JDM Kuro R34
    sideProfile.moveTo(frontZ + 0.08, baseBottom);
    sideProfile.lineTo(frontZ, baseBottom + 0.34);
    sideProfile.quadraticCurveTo(frontZ + 0.25, beltY - 0.02, frontZ + 1.06, beltY + 0.04);
    sideProfile.lineTo(frontZ + 1.68, beltY + 0.5);
    sideProfile.quadraticCurveTo(0.28, beltY + 0.54, rearZ - 0.92, beltY + 0.1);
    sideProfile.lineTo(rearZ - 0.08, beltY + 0.08);
    sideProfile.lineTo(rearZ, baseBottom + 0.12);
  }
  sideProfile.closePath();

  const extrudeSettings = {
    depth: bodyW,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.12,
  };
  const chassisGeo = trackGeo(new THREE.ExtrudeGeometry(sideProfile, extrudeSettings));
  chassisGeo.translate(0, 0, -bodyW * 0.5);
  chassisGeo.rotateY(-Math.PI / 2);
  chassisGeo.computeVertexNormals();
  const chassisMesh = new THREE.Mesh(chassisGeo, paintMat);
  chassisMesh.castShadow = !isSoftwareGl;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // Smooth sculpted beveled glass greenhouse canopy (zero boxy edges!)
  if (arch === 'spyder') {
    const windshield = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.78, 0.46, 0.06)),
      glassMat
    );
    windshield.position.set(0, beltY + 0.22, frontZ + 1.24);
    windshield.rotation.x = -0.68;
    bodyGroup.add(windshield);
    // Brushed aluminum windshield frame surround
    const frameTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.8, 0.045, 0.08)),
      chromeMat
    );
    frameTop.position.set(0, beltY + 0.39, frontZ + 1.38);
    bodyGroup.add(frameTop);
  } else {
    const canopyShape = new THREE.Shape();
    if (arch === 'suv') {
      canopyShape.moveTo(frontZ + 1.2, beltY + 0.02);
      canopyShape.lineTo(frontZ + 1.56, beltY + 0.64);
      canopyShape.lineTo(rearZ - 0.22, beltY + 0.64);
      canopyShape.lineTo(rearZ - 0.04, beltY + 0.04);
    } else if (arch === 'pickup') {
      canopyShape.moveTo(frontZ + 1.34, beltY + 0.02);
      canopyShape.lineTo(frontZ + 1.72, beltY + 0.64);
      canopyShape.lineTo(rearZ - 1.76, beltY + 0.64);
      canopyShape.lineTo(rearZ - 1.66, beltY + 0.02);
    } else if (arch === 'hatch') {
      canopyShape.moveTo(frontZ + 0.86, beltY + 0.02);
      canopyShape.lineTo(frontZ + 1.38, beltY + 0.54);
      canopyShape.lineTo(rearZ - 0.42, beltY + 0.54);
      canopyShape.lineTo(rearZ - 0.04, beltY + 0.02);
    } else if (arch === 'gt') {
      canopyShape.moveTo(frontZ + 0.94, beltY + 0.02);
      canopyShape.lineTo(frontZ + 1.5, beltY + 0.43);
      canopyShape.quadraticCurveTo(0.25, beltY + 0.49, rearZ - 0.94, beltY + 0.14);
      canopyShape.lineTo(rearZ - 0.48, beltY + 0.06);
    } else {
      canopyShape.moveTo(frontZ + 1.02, beltY + 0.02);
      canopyShape.lineTo(frontZ + 1.64, beltY + 0.49);
      canopyShape.lineTo(rearZ - 1.12, beltY + 0.49);
      canopyShape.lineTo(rearZ - 0.62, beltY + 0.04);
    }
    canopyShape.closePath();

    const canopyW = spec.width * 0.82;
    const canopyGeo = trackGeo(
      new THREE.ExtrudeGeometry(canopyShape, {
        depth: canopyW,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.045,
        bevelThickness: 0.055,
      })
    );
    canopyGeo.translate(0, 0, -canopyW * 0.5);
    canopyGeo.rotateY(-Math.PI / 2);
    canopyGeo.computeVertexNormals();
    const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
    bodyGroup.add(canopyMesh);

    // Gloss black center B-pillars for realistic coupe/sedan window framing
    for (const s of [-1, 1]) {
      const bPillar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.045, arch === 'suv' || arch === 'pickup' ? 0.56 : 0.42, 0.14)),
        matteTrimMat
      );
      bPillar.position.set(s * (spec.width * 0.455), beltY + 0.25, arch === 'pickup' ? -0.45 : 0.12);
      bodyGroup.add(bPillar);
    }
  }

  // Dark recessed wheel-well arch liners so tires sit cleanly inside sculpted fenders
  const wellMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x06070a, side: THREE.DoubleSide }));
  const wellGeo = trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 1.15, spec.wheelRadius * 1.15, 0.42, 16, 1, true, 0, Math.PI));
  wellGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-spec.wheelTrack * 0.46, -spec.wheelBase * 0.5],
    [spec.wheelTrack * 0.46, -spec.wheelBase * 0.5],
    [-spec.wheelTrack * 0.46, spec.wheelBase * 0.5],
    [spec.wheelTrack * 0.46, spec.wheelBase * 0.5],
  ]) {
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.set(wx, spec.wheelRadius * 1.02, wz);
    bodyGroup.add(well);
  }

  // Interior Cabin Details (visible through glass, hood view, and open doors!)
  const seatZ = arch === 'pickup' ? -0.3 : 0.08;
  for (const sx of [-0.42, 0.42]) {
    const seatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.54, 0.16)), seatAccentMat);
    seatBack.position.set(sx, beltY + 0.08, seatZ + 0.24);
    seatBack.rotation.x = -0.18;
    bodyGroup.add(seatBack);
    const seatBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.48)), seatAccentMat);
    seatBase.position.set(sx, beltY - 0.14, seatZ);
    bodyGroup.add(seatBase);
    if (arch === 'spyder') {
      const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.14, 0.028, 8, 16, Math.PI)), chromeMat);
      hoop.position.set(sx, beltY + 0.28, seatZ + 0.4);
      bodyGroup.add(hoop);
    }
  }
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spec.width * 0.72, 0.2, 0.36)), interiorMat);
  dash.position.set(0, beltY + 0.02, seatZ - 0.72);
  bodyGroup.add(dash);
  const navScreen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.04)), screenMat);
  navScreen.position.set(0, beltY + 0.12, seatZ - 0.54);
  bodyGroup.add(navScreen);
  const steeringWheel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.15, 0.025, 8, 18)), matteTrimMat);
  steeringWheel.position.set(-0.42, beltY + 0.08, seatZ - 0.46);
  steeringWheel.rotation.x = 0.35;
  bodyGroup.add(steeringWheel);

  // Pickup open cargo bed liner + sport roll bar
  if (arch === 'pickup') {
    const bedLiner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.74, 0.08, 1.56)),
      matteTrimMat
    );
    bedLiner.position.set(0, beltY + 0.08, rearZ - 0.88);
    bodyGroup.add(bedLiner);

    for (const sx of [-1, 1]) {
      const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 10)), matteTrimMat);
      bar.position.set(sx * (spec.width * 0.34), beltY + 0.36, rearZ - 1.55);
      bodyGroup.add(bar);
    }
    const crossBar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.04, 0.04, spec.width * 0.7, 10)),
      matteTrimMat
    );
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, beltY + 0.64, rearZ - 1.55);
    bodyGroup.add(crossBar);
  }

  // Shark-fin roof antenna (skip on spyder)
  if (arch !== 'spyder' && arch !== 'pickup') {
    const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.14, 0.24)), paintMat);
    fin.position.set(0, beltY + (arch === 'suv' ? 0.72 : 0.57), rearZ - (arch === 'hatch' ? 0.72 : 1.32));
    bodyGroup.add(fin);
  }

  // Front carbon splitter + recessed intercooler grille + rear diffuser
  const splitter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.94, 0.06, 0.34)),
    carbonMat
  );
  splitter.position.set(0, baseBottom - 0.02, frontZ - 0.04);
  bodyGroup.add(splitter);

  const grille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.54, arch === 'suv' || arch === 'pickup' ? 0.44 : 0.22, 0.08)),
    matteTrimMat
  );
  grille.position.set(0, baseBottom + (arch === 'suv' || arch === 'pickup' ? 0.46 : 0.24), frontZ - 0.09);
  bodyGroup.add(grille);

  const diffuser = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.86, 0.18, 0.16)),
    carbonMat
  );
  diffuser.position.set(0, baseBottom + 0.08, rearZ + 0.08);
  bodyGroup.add(diffuser);

  // Quad chrome exhausts + additive Nitro flames
  const exGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12));
  exGeo.rotateX(Math.PI / 2);
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.65, 10));
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  for (const sx of [-0.56, -0.4, 0.4, 0.56]) {
    const tip = new THREE.Mesh(exGeo, chromeMat);
    tip.position.set(sx, baseBottom + 0.1, rearZ + 0.14);
    bodyGroup.add(tip);
  }
  for (const sx of [-0.48, 0.48]) {
    const fl = new THREE.Mesh(flameGeo, flameMat);
    fl.position.set(sx, baseBottom + 0.1, rearZ + 0.52);
    fl.visible = false;
    bodyGroup.add(fl);
    nitroFlames.push(fl);
  }

  // Side aero skirts + flared fender arches
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.09, spec.wheelBase * 0.72));
  for (const s of [-1, 1]) {
    const sk = new THREE.Mesh(skirtGeo, carbonMat);
    sk.position.set(s * (spec.width * 0.47), baseBottom + 0.04, 0);
    bodyGroup.add(sk);
  }

  // SUV rear spare tire carrier
  if (arch === 'suv') {
    const spare = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18)),
      tireMat
    );
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, baseBottom + 0.68, rearZ + 0.14);
    bodyGroup.add(spare);
    const spareCover = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.28, 16)),
      paintMat
    );
    spareCover.rotation.x = Math.PI / 2;
    spareCover.position.set(0, baseBottom + 0.68, rearZ + 0.15);
    bodyGroup.add(spareCover);
  }

  // Recessed Dual-Projector LED Headlight Pods, DRL Blades, Smoked Taillight Housing & Turn Signals
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.15, 0.09)), matteTrimMat);
    pod.position.set(s * (spec.width * 0.33), baseBottom + 0.38, frontZ - 0.075);
    bodyGroup.add(pod);

    const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.095, 0.07)), headlightMat);
    hl.position.set(s * (spec.width * 0.33), baseBottom + 0.39, frontZ - 0.105);
    bodyGroup.add(hl);

    // Twin chrome LED projector lenses inside headlamp pod
    for (const px of [-0.09, 0.09]) {
      const proj = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 12)).rotateX(Math.PI / 2),
        chromeMat
      );
      proj.position.set(s * (spec.width * 0.33) + px, baseBottom + 0.39, frontZ - 0.115);
      bodyGroup.add(proj);
    }

    const drl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.028, 0.09)), drlMat);
    drl.position.set(s * (spec.width * 0.33), baseBottom + 0.315, frontZ - 0.108);
    bodyGroup.add(drl);

    const sigMat = s < 0 ? leftSignalMat : rightSignalMat;
    const fSig = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.05, 0.1)), sigMat);
    fSig.position.set(s * (spec.width * 0.44), baseBottom + 0.34, frontZ - 0.085);
    bodyGroup.add(fSig);

    const rSig = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.06, 0.1)), sigMat);
    rSig.position.set(s * (spec.width * 0.4), baseBottom + 0.48, rearZ + 0.095);
    bodyGroup.add(rSig);
  }

  // Deep smoked taillight bezel + full-width glowing LED light blade
  const tailHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.86, 0.13, 0.075)),
    matteTrimMat
  );
  tailHousing.position.set(0, baseBottom + 0.48, rearZ + 0.065);
  bodyGroup.add(tailHousing);

  const tailBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.74, 0.068, 0.08)),
    brakelightMat
  );
  tailBar.position.set(0, baseBottom + 0.48, rearZ + 0.095);
  bodyGroup.add(tailBar);

  // License plate
  const plateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  const plate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.12, 0.04)), plateMat);
  plate.position.set(0, baseBottom + 0.28, rearZ + 0.12);
  bodyGroup.add(plate);

  // ------------------------------------------------------------------
  // 2. ANIMATED OPENABLE DOORS (1), HOOD (2) & ENGINE BAY, TRUNK (3)
  // ------------------------------------------------------------------
  const doorLen = 1.24;
  const doorH = Math.min(0.56, spec.bodyHeight * 0.85);
  const doorPivotZ = -0.58;
  const doorY = baseBottom + spec.bodyHeight * 0.56;

  const makeDoor = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (spec.width * 0.48), doorY, doorPivotZ);
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, doorH, doorLen)), paintMat);
    panel.position.set(0, 0, doorLen * 0.5);
    pivot.add(panel);

    const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.04, 0.18)), chromeMat);
    handle.position.set(side * 0.045, doorH * 0.25, doorLen * 0.78);
    pivot.add(handle);

    const mirrorArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.05, 0.06)), matteTrimMat);
    mirrorArm.position.set(side * 0.11, doorH * 0.46, 0.22);
    pivot.add(mirrorArm);
    const mirrorCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.14)), paintMat);
    mirrorCap.position.set(side * 0.19, doorH * 0.49, 0.2);
    pivot.add(mirrorCap);

    bodyGroup.add(pivot);
    return pivot;
  };
  const leftDoorPivot = makeDoor(-1);
  const rightDoorPivot = makeDoor(1);

  // Openable Hood (hinged near windshield) + detailed Engine Bay underneath
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, beltY + 0.05, frontZ + 1.02);
  const hoodPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.74, 0.045, 0.96)),
    paintMat
  );
  hoodPanel.position.set(0, 0.015, -0.48);
  hoodPivot.add(hoodPanel);
  bodyGroup.add(hoodPivot);

  const engineBay = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.56, 0.22, 0.76)),
    matteTrimMat
  );
  engineBay.position.set(0, beltY - 0.1, frontZ + 0.55);
  bodyGroup.add(engineBay);
  const valveCover = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.1, 0.54)),
    caliperMat
  );
  valveCover.position.set(0, beltY + 0.01, frontZ + 0.56);
  bodyGroup.add(valveCover);

  // Openable Trunk lid
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, beltY + 0.06, rearZ - 0.85);
  const trunkPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.72, 0.045, 0.76)),
    paintMat
  );
  trunkPanel.position.set(0, 0.015, 0.38);
  trunkPivot.add(trunkPanel);
  bodyGroup.add(trunkPivot);

  // Optional Swan-Neck Carbon GT Wing
  const spoilerGroup = new THREE.Group();
  const blade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.width * 0.98, 0.055, 0.32)),
    carbonMat
  );
  blade.position.set(0, beltY + (arch === 'hatch' ? 0.68 : 0.42), rearZ - 0.14);
  blade.rotation.x = 0.14;
  spoilerGroup.add(blade);
  for (const sx of [-0.46, 0.46]) {
    const leg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, arch === 'hatch' ? 0.22 : 0.34, 0.16)),
      carbonMat
    );
    leg.position.set(sx, beltY + (arch === 'hatch' ? 0.54 : 0.24), rearZ - 0.18);
    spoilerGroup.add(leg);
    const endplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.18, 0.38)), paintMat);
    endplate.position.set(sx < 0 ? -spec.width * 0.49 : spec.width * 0.49, blade.position.y, rearZ - 0.14);
    spoilerGroup.add(endplate);
  }
  spoilerGroup.visible = tuning.spoiler;
  bodyGroup.add(spoilerGroup);

  // Headlight SpotLight beams (skip on showroom display cars and software WebGL)
  const headlightBeams: THREE.SpotLight[] = [];
  if (!isSoftwareGl && !isShowroomDisplay) {
    for (const s of [-0.55, 0.55]) {
      const spot = new THREE.SpotLight(0xfff4d6, 0, 48, Math.PI / 5.4, 0.58, 1.35);
      spot.position.set(s, baseBottom + 0.48, frontZ - 0.2);
      spot.target.position.set(s, 0, frontZ - 26);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      headlightBeams.push(spot);
    }
  }

  // ------------------------------------------------------------------
  // 3. 10-SPOKE CONCAVE FORGED WHEELS + BRAKE ROTORS & RED CALIPERS
  // ------------------------------------------------------------------
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];
  const wheelCambers: THREE.Group[] = [];

  const r = spec.wheelRadius;
  const wheelW = arch === 'suv' || arch === 'pickup' ? 0.38 : 0.32;
  const tireGeo = trackGeo(new THREE.CylinderGeometry(r, r, wheelW, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = trackGeo(new THREE.CylinderGeometry(r * 0.72, r * 0.72, wheelW + 0.015, 22, 1, true));
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = trackGeo(new THREE.TorusGeometry(r * 0.71, 0.025, 8, 24));
  rimLipGeo.rotateY(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.045, r * 1.24, 0.042));
  const rotorGeo = trackGeo(new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.05, 18));
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.11, r * 0.34, r * 0.24));

  const positions: [number, number, number, number][] = [
    [-spec.wheelTrack * 0.5, r, -spec.wheelBase * 0.5, -1],
    [spec.wheelTrack * 0.5, r, -spec.wheelBase * 0.5, 1],
    [-spec.wheelTrack * 0.5, r, spec.wheelBase * 0.5, -1],
    [spec.wheelTrack * 0.5, r, spec.wheelBase * 0.5, 1],
  ];

  for (const [wx, wy, wz, side] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const camber = new THREE.Group();
    const spin = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    spin.add(tire);

    const barrel = new THREE.Mesh(rimBarrelGeo, wheelMat);
    spin.add(barrel);

    const lip = new THREE.Mesh(rimLipGeo, chromeMat);
    lip.position.x = side * (wheelW * 0.48);
    spin.add(lip);

    // Concave forged twin-spoke design + recessed metallic center cap
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const a = (sIdx * Math.PI * 2) / 5;
      for (const spread of [-0.11, 0.11]) {
        const spoke = new THREE.Mesh(spokeGeo, wheelMat);
        spoke.rotation.x = a + spread;
        spoke.scale.set(0.85, 0.56, 0.78);
        const midR = r * 0.38;
        spoke.position.set(
          side * (wheelW * 0.36),
          Math.cos(a + spread) * midR,
          -Math.sin(a + spread) * midR
        );
        spin.add(spoke);
      }
    }

    const hub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.16, r * 0.18, wheelW + 0.04, 14)).rotateZ(Math.PI / 2),
      chromeMat
    );
    spin.add(hub);

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = side * 0.01;
    spin.add(rotor);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(side * 0.03, r * 0.28, -r * 0.32);
    camber.add(caliper);

    camber.add(spin);
    pivot.add(camber);
    root.add(pivot);

    wheelPivots.push(pivot);
    wheelCambers.push(camber);
    wheelMeshes.push(spin);
  }

  let currentDoorAngle = 0;
  let currentHoodAngle = 0;
  let currentTrunkAngle = 0;

  const applyTuning = (t: CarTuning) => {
    paintMat.color.set(t.paintHex);
    wheelMat.color.set(t.wheelHex);
    glassMat.opacity = Math.max(0.42, t.tintOpacity);
    spoilerGroup.visible = t.spoiler;
    bodyGroup.position.y = t.rideHeight;
    const rad = THREE.MathUtils.degToRad(t.camberDeg);
    wheelCambers[0].rotation.z = -rad;
    wheelCambers[1].rotation.z = rad;
    wheelCambers[2].rotation.z = -rad;
    wheelCambers[3].rotation.z = rad;

    if (t.underglowHex) {
      underglowMesh.visible = true;
      underglowMat.color.set(t.underglowHex);
      underglowMat.opacity = 0.72;
    } else {
      underglowMesh.visible = false;
      underglowMat.opacity = 0;
    }
  };
  applyTuning(tuning);

  const setLights = (
    headlights: boolean,
    braking: boolean,
    leftSignal: boolean,
    rightSignal: boolean,
    night: boolean,
    blinkOn: boolean
  ) => {
    headlightMat.emissiveIntensity = headlights ? 3.2 : 0.7;
    brakelightMat.emissiveIntensity = braking ? 3.6 : headlights ? 1.3 : 0.45;
    leftSignalMat.emissiveIntensity = leftSignal && blinkOn ? 3.8 : 0;
    rightSignalMat.emissiveIntensity = rightSignal && blinkOn ? 3.8 : 0;
    const beamPower = headlights ? (night ? 75 : 22) : 0;
    headlightBeams.forEach((b) => (b.intensity = beamPower));
  };

  const setOpenables = (doorsOpen: boolean, hoodOpen: boolean, trunkOpen: boolean, dt: number) => {
    currentDoorAngle = THREE.MathUtils.damp(currentDoorAngle, doorsOpen ? 0.92 : 0, 7, dt);
    currentHoodAngle = THREE.MathUtils.damp(currentHoodAngle, hoodOpen ? 0.78 : 0, 6, dt);
    currentTrunkAngle = THREE.MathUtils.damp(currentTrunkAngle, trunkOpen ? 0.85 : 0, 6, dt);
    leftDoorPivot.rotation.y = -currentDoorAngle;
    rightDoorPivot.rotation.y = currentDoorAngle;
    hoodPivot.rotation.x = currentHoodAngle;
    trunkPivot.rotation.x = -currentTrunkAngle;
  };

  const setNitroVisual = (active: boolean, time: number) => {
    nitroFlames.forEach((f, idx) => {
      f.visible = active;
      if (active) {
        (f.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
        const flicker = 0.8 + Math.sin(time * 48 + idx * 2.1) * 0.35;
        f.scale.set(0.95, 0.95, flicker * 1.45);
      }
    });
  };

  const setBrakeHeat = (heat: number) => {
    const clamped = Math.max(0, Math.min(1, heat));
    rotorMat.emissiveIntensity = clamped * 2.8;
  };

  const setBackfire = (active: boolean) => {
    if (!active) return;
    nitroFlames.forEach((f) => {
      f.visible = true;
      (f.material as THREE.MeshBasicMaterial).color.setHex(0xff8c1a);
      f.scale.set(1.25, 1.25, 0.78);
    });
  };

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelMeshes,
    wheelCambers,
    leftDoorPivot,
    rightDoorPivot,
    hoodPivot,
    trunkPivot,
    nitroFlames,
    paintMat,
    wheelMat,
    glassMat,
    headlightMat,
    brakelightMat,
    leftSignalMat,
    rightSignalMat,
    spoilerGroup,
    underglowMesh,
    underglowMat,
    headlightBeams,
    carId,
    applyTuning,
    setLights,
    setOpenables,
    setNitroVisual,
    setBrakeHeat,
    setBackfire,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
