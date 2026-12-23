import * as THREE from 'three';
import { buildCarRig, CarRig } from './carBuilder';
import {
  BEACH_SHORE_X,
  CIRCUIT_CENTER,
  CITY_ROADS,
  DEALERSHIPS,
  DESERT_JUMP_POS,
  FERRIS_PARK_POS,
  GAS_STATIONS,
  getCarSpec,
  getDefaultTuning,
  HIGHWAY_OUTPOST_INTERVAL,
  HIGHWAY_WIDTH,
  ISLAND_CENTER_X,
  ISLAND_RADIUS,
  LIGHTHOUSE_POS,
  OCEAN_LEVEL,
  OUTER_CITIES,
  OuterCityDef,
  outerGroundHeightAt,
  PLAZA_POS,
  RAMP_PARK_POS,
  RING_ROAD,
  ROAD_WIDTH,
  ROUNDABOUT_POS,
  TOLL_GATE_Z,
  WORLD_HALF_SIZE,
} from './config';
import { ProceduralTextures } from './textures';
import { CarId, DealershipDef, DealershipId, TimeOfDay } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface StuntRamp {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  dir: 'north' | 'east';
}

export interface TrafficCar {
  mesh: THREE.Group;
  x: number;
  z: number;
  heading: number;
  axis: 'x' | 'z';
  lanePos: number;
  coord: number;
  dir: 1 | -1;
  speed: number;
  curSpeed: number;
  knockVx: number;
  knockVz: number;
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  halfW: number;
  halfL: number;
}

export interface ShowroomCarEntry {
  carId: CarId;
  dealershipId: DealershipId;
  dealershipName: string;
  worldX: number;
  worldZ: number;
  turntable: THREE.Group;
  rig: CarRig;
}

export interface BuiltWorld {
  colliders: ColliderBox[];
  ramps: StuntRamp[];
  traffic: TrafficCar[];
  showroomCars: ShowroomCarEntry[];
  sunLight: THREE.DirectionalLight;
  missionMarker: THREE.Group;
  missionRing: THREE.Mesh;
  applyTimeOfDay: (tod: TimeOfDay) => void;
  updateAnimated: (time: number, dt: number, centerX: number, centerZ: number) => void;
  updateTraffic: (dt: number, playerX: number, playerZ: number, night: boolean) => void;
  setMissionMarker: (visible: boolean, x: number, z: number, radius: number, colorHex?: number) => void;
  dispose: () => void;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): BuiltWorld {
  const disposables: { dispose: () => void }[] = [];
  const showroomRigs: CarRig[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const colliders: ColliderBox[] = [];
  const ramps: StuntRamp[] = [];
  const traffic: TrafficCar[] = [];
  const showroomCars: ShowroomCarEntry[] = [];

  // Shared unit primitives keep draw memory low across the 2.56km world
  const unitBox = track(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = track(new THREE.CylinderGeometry(1, 1, 1, 16));

  // ------------------------------------------------------------------
  // 1. PROCEDURAL GLSL ATMOSPHERIC SKY DOME (Sun, Halo, Clouds, Stars)
  // ------------------------------------------------------------------
  const skyGeo = track(new THREE.SphereGeometry(3600, 32, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTopColor: { value: new THREE.Color(0x1652a8) },
        uMidColor: { value: new THREE.Color(0x3b8ce0) },
        uHorizonColor: { value: new THREE.Color(0x78baf2) },
        uSunColor: { value: new THREE.Color(0xfff1c4) },
        uSunDir: { value: new THREE.Vector3(0.56, 0.52, 0.42).normalize() },
        uNightAmount: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldDir;
        uniform float uTime;
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uNightAmount;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uMidColor, pow(smoothstep(0.0, 0.24, h), 0.78));
          sky = mix(sky, uTopColor, smoothstep(0.16, 0.78, h));

          vec3 sDir = normalize(uSunDir);
          float sunDot = max(dot(dir, sDir), 0.0);
          // Crisp Mie sun glow & clean horizon solar disc
          float corona = pow(sunDot, 22.0) * 0.16 + pow(sunDot, 96.0) * 0.34 + pow(sunDot, 420.0) * 0.75;
          float disk = smoothstep(0.9982, 0.9993, sunDot);
          sky += uSunColor * (corona + disk * 1.4) * (1.0 - uNightAmount * 0.72);

          // Multi-layer sunlit cumulus clouds with blue shadowed bases & warm golden rims
          if (dir.y > 0.025) {
            vec2 cloudUv = dir.xz / (dir.y + 0.18) * 0.92 + vec2(uTime * 0.006, uTime * 0.0025);
            float baseC = fbm(cloudUv);
            float detailC = fbm(cloudUv * 2.3 - vec2(uTime * 0.009, 0.0));
            float density = baseC * 0.72 + detailC * 0.28;
            float cloudMask = smoothstep(0.51, 0.76, density) * smoothstep(0.025, 0.2, dir.y) * (1.0 - uNightAmount * 0.78);

            // Offset sample toward sun for fake volumetric self-shadowing
            vec2 sunStep = normalize(sDir.xz + vec2(0.0001)) * 0.14;
            float litSample = fbm(cloudUv + sunStep);
            float rimLight = clamp(1.0 - (litSample - baseC) * 2.6, 0.25, 1.15);

            vec3 shadowCol = mix(vec3(0.42, 0.56, 0.76), uMidColor * 0.72, 0.45);
            vec3 brightCol = mix(vec3(0.97, 0.98, 1.0), uSunColor, 0.28 + pow(sunDot, 5.0) * 0.35);
            vec3 cloudCol = mix(shadowCol, brightCol, smoothstep(0.28, 0.98, rimLight));
            sky = mix(sky, cloudCol, cloudMask * 0.78);
          }

          // Twinkling night stars + subtle Milky Way glow band
          if (uNightAmount > 0.05 && dir.y > 0.04) {
            float mw = exp(-pow(abs(dir.x * 0.65 + dir.z * 0.4 - 0.15), 2.0) * 14.0) * smoothstep(0.08, 0.55, dir.y);
            sky += vec3(0.08, 0.12, 0.22) * mw * uNightAmount;

            vec2 starUv = floor(dir.xz / (dir.y + 0.09) * 115.0);
            float st = hash(starUv);
            if (st > 0.989) {
              float tw = 0.6 + 0.4 * sin(uTime * 2.8 + st * 55.0);
              float mag = smoothstep(0.989, 0.999, st);
              sky += mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.92, 0.8), fract(st * 13.7)) * uNightAmount * tw * (0.45 + mag * 0.85);
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // ------------------------------------------------------------------
  // 2. THREE-POINT OUTDOOR LIGHTING RIG
  // ------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xbde0ff, 0x526348, 1.08);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.5);
  sunLight.position.set(130, 165, 100);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 15;
    sunLight.shadow.camera.far = 480;
    const d = 155;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.04;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(0x8bc2ff, 0.68);
  rimLight.position.set(-140, 80, -140);
  scene.add(rimLight);

  // ------------------------------------------------------------------
  // 3. STREAMING 90 KM MULTI-BIOME TERRAIN + ENDLESS ANIMATED OCEAN
  // ------------------------------------------------------------------
  const TERRAIN_SIZE = 4800;
  const TERRAIN_SEGS = 96;
  const TERRAIN_SNAP = 120;
  const terrainGeo = track(new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGS, TERRAIN_SEGS));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const baseLocalX = new Float32Array(posAttr.count);
  const baseLocalZ = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    baseLocalX[i] = posAttr.getX(i);
    baseLocalZ[i] = posAttr.getZ(i);
  }
  const colorArray = new Float32Array(posAttr.count * 3);
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

  const cTmp = new THREE.Color();
  const cGrass = new THREE.Color(0x4c733d);
  const cEuro = new THREE.Color(0x5c7f43);
  const cDesert = new THREE.Color(0xc28558);
  const cSalt = new THREE.Color(0xe6dfd3);
  const cSand = new THREE.Color(0xdcc08c);
  const cAlpine = new THREE.Color(0x3f6440);
  const cRock = new THREE.Color(0x6e6a64);
  const cSnow = new THREE.Color(0xf1f5fa);

  let lastTerrainSnapX = NaN;
  let lastTerrainSnapZ = NaN;

  const streamTerrainNoise = track(textures.terrainNoise.clone());
  streamTerrainNoise.needsUpdate = true;
  streamTerrainNoise.repeat.set(TERRAIN_SIZE / 80, TERRAIN_SIZE / 80);

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: streamTerrainNoise,
      bumpMap: textures.terrainBump,
      bumpScale: 0.26,
      roughnessMap: textures.terrainRoughness,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  const updateStreamingTerrain = (cx: number, cz: number) => {
    const snapX = Math.round(cx / TERRAIN_SNAP) * TERRAIN_SNAP;
    const snapZ = Math.round(cz / TERRAIN_SNAP) * TERRAIN_SNAP;
    if (snapX === lastTerrainSnapX && snapZ === lastTerrainSnapZ) return;
    lastTerrainSnapX = snapX;
    lastTerrainSnapZ = snapZ;

    terrain.position.set(snapX, 0, snapZ);
    streamTerrainNoise.offset.set(snapX / 80, -snapZ / 80);

    const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
    const cols = colAttr.array as Float32Array;
    for (let i = 0; i < posAttr.count; i++) {
      const wx = baseLocalX[i] + snapX;
      const wz = baseLocalZ[i] + snapZ;
      const y = outerGroundHeightAt(wx, wz);
      posAttr.setY(i, y);

      cTmp.copy(cGrass);
      // Euro & Core North
      if (wz < -200 && Math.abs(wx) < 300) {
        cTmp.lerp(cEuro, Math.min(1, (-200 - wz) / 140) * 0.85);
      }
      // Red Rock Desert & West Badlands
      if ((wz > 160 && wx < 200) || wx < -1100) {
        const d1 = wz > 160 && wx < 200 ? Math.min(1, (wz - 160) / 160) * Math.min(1, (200 - wx) / 180) : 0;
        const d2 = wx < -1100 ? Math.min(1, (-1100 - wx) / 600) : 0;
        cTmp.lerp(cDesert, Math.max(d1, d2));
      }
      // Grand Salt Flats (far South)
      if (wz > 16000) {
        const sf = Math.min(1, (wz - 16000) / 3500);
        cTmp.lerp(cSalt, sf * 0.92);
      }
      // Mountain Pass & North Alpine Biome
      if ((wx < -220 && wz < -200) || wz < -1200) {
        const m1 = wx < -220 && wz < -200 ? Math.min(1, (-220 - wx) / 140) * Math.min(1, (-200 - wz) / 140) : 0;
        const m2 = wz < -1200 ? Math.min(1, (-1200 - wz) / 1000) : 0;
        cTmp.lerp(cAlpine, Math.max(m1, m2));
      }
      // Coastal Sand & Horizon Island Beach
      if (wx > 660) {
        cTmp.lerp(cSand, Math.min(1, (wx - 660) / 90));
      }
      // Rocky slopes & Glacier Snow Peaks
      if (y > 14) {
        cTmp.lerp(cRock, Math.min(1, (y - 14) / 28) * 0.72);
      }
      if ((wz < -14000 && y > 26) || (wz < -22000 && y > 8)) {
        const sn = Math.min(1, (y - 8) / 34);
        cTmp.lerp(cSnow, sn * 0.9);
      }
      cols[i * 3] = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    terrainGeo.computeVertexNormals();
    terrainGeo.computeBoundingSphere();
  };
  updateStreamingTerrain(0, 0);

  // Endless Player-Following Animated Reflective Ocean east of x = 755
  const OCEAN_SIZE = 5600;
  const oceanGeo = track(new THREE.PlaneGeometry(OCEAN_SIZE, OCEAN_SIZE, 28, 28));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uShallow: { value: new THREE.Color(0x16a7bf) },
        uDeep: { value: new THREE.Color(0x063761) },
        uSkyColor: { value: new THREE.Color(0x5ea8eb) },
        uSunDir: { value: new THREE.Vector3(0.56, 0.52, 0.42).normalize() },
        uSunColor: { value: new THREE.Color(0xfff2cf) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vSlope;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w1 = sin(wp.x * 0.048 + uTime * 1.45) * 0.2;
          float w2 = cos(wp.z * 0.036 + uTime * 1.12) * 0.18;
          float w3 = sin((wp.x * 0.09 - wp.z * 0.07) + uTime * 2.1) * 0.09;
          wp.y += w1 + w2 + w3;
          vSlope = vec2(
            cos(wp.x * 0.048 + uTime * 1.45) * 0.09 + cos((wp.x * 0.09 - wp.z * 0.07) + uTime * 2.1) * 0.07,
            -sin(wp.z * 0.036 + uTime * 1.12) * 0.08 - cos((wp.x * 0.09 - wp.z * 0.07) + uTime * 2.1) * 0.06
          );
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uSkyColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        varying vec2 vSlope;

        float ripple(vec2 p) {
          return sin(p.x * 0.65 + uTime * 2.2) * cos(p.y * 0.52 - uTime * 1.7) * 0.08
               + sin(p.x * 1.4 - p.y * 1.1 + uTime * 3.1) * 0.04;
        }

        void main() {
          float depthT = clamp((vWorldPos.x - 755.0) / 280.0, 0.0, 1.0);
          vec3 base = mix(uShallow, uDeep, smoothstep(0.0, 1.0, depthT));

          float r1 = ripple(vWorldPos.xz * 0.38);
          float r2 = ripple(vWorldPos.xz * 0.92 + vec2(12.3, 4.7));
          vec3 n = normalize(vec3(-vSlope.x + r1 * 0.75 + r2 * 0.55, 1.0, -vSlope.y + r1 * 0.45 - r2 * 0.65));

          vec3 v = normalize(cameraPosition - vWorldPos);
          vec3 l = normalize(uSunDir);
          vec3 h = normalize(l + v);

          // Crisp dual-lobe solar glint path across ripples
          float specSharp = pow(max(dot(n, h), 0.0), 220.0) * 1.45;
          float specBroad = pow(max(dot(n, h), 0.0), 28.0) * 0.24;
          float fres = pow(1.0 - max(dot(n, v), 0.0), 3.6);
          vec3 waterCol = mix(base, uSkyColor, clamp(fres * 0.78, 0.0, 0.85));

          // Animated shoreline surf foam lines
          float shoreWave = sin(vWorldPos.x * 0.22 - uTime * 2.6 + sin(vWorldPos.z * 0.08) * 1.4);
          float foamEdge = smoothstep(42.0, 0.0, abs(vWorldPos.x - 766.0)) * smoothstep(0.15, 0.85, shoreWave * 0.5 + 0.5);
          float foamBase = smoothstep(14.0, 0.0, abs(vWorldPos.x - 760.0));
          float foam = clamp(foamEdge * 0.65 + foamBase * 0.75, 0.0, 0.9);

          vec3 col = waterCol + uSunColor * (specSharp + specBroad) + vec3(0.92, 0.97, 1.0) * foam * 0.58;
          gl_FragColor = vec4(col, 0.92);
        }
      `,
    })
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(745 + OCEAN_SIZE * 0.5, OCEAN_LEVEL, 0);
  scene.add(ocean);

  // ------------------------------------------------------------------
  // 4. ROADS, 4-LANE HIGHWAYS, EURO ROUNDABOUT, RACE CIRCUIT & PIER
  // ------------------------------------------------------------------
  const roadMatV = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltV,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.9,
      metalness: 0.1,
      envMapIntensity: 1.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const roadMatH = track(roadMatV.clone());
  roadMatH.map = textures.asphaltH;

  const hwyMatV = track(
    new THREE.MeshStandardMaterial({
      map: textures.highwayV,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.86,
      metalness: 0.12,
      envMapIntensity: 1.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const hwyMatH = track(hwyMatV.clone());
  hwyMatH.map = textures.highwayH;

  const plainAsphaltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x252932,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.88,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const cwMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.crosswalk,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      bumpMap: textures.sidewalkBump,
      bumpScale: 0.08,
      roughness: 0.82,
      metalness: 0.04,
    })
  );

  // Downtown 2-lane city grid (-180..180, flush at outer corner intersections with zero dead-end stubs)
  const cityRoadLen = 360 + ROAD_WIDTH;
  const cityGeoV = track(new THREE.PlaneGeometry(ROAD_WIDTH, cityRoadLen)).rotateX(-Math.PI / 2);
  const cityGeoH = track(new THREE.PlaneGeometry(cityRoadLen, ROAD_WIDTH)).rotateX(-Math.PI / 2);
  const interGeo = track(new THREE.PlaneGeometry(ROAD_WIDTH + 0.6, ROAD_WIDTH + 0.6)).rotateX(-Math.PI / 2);
  const cwGeo = track(new THREE.PlaneGeometry(ROAD_WIDTH - 0.8, 3.2)).rotateX(-Math.PI / 2);

  for (const r of CITY_ROADS) {
    if (r === 0) continue; // central axes are 4-lane grand highways!
    const rv = new THREE.Mesh(cityGeoV, roadMatV);
    rv.position.set(r, 0.04, 0);
    rv.receiveShadow = true;
    scene.add(rv);

    const rh = new THREE.Mesh(cityGeoH, roadMatH);
    rh.position.set(0, 0.045, r);
    rh.receiveShadow = true;
    scene.add(rh);
  }
  for (const rx of CITY_ROADS) {
    for (const rz of CITY_ROADS) {
      const inter = new THREE.Mesh(interGeo, plainAsphaltMat);
      inter.position.set(rx, 0.06, rz);
      inter.receiveShadow = true;
      scene.add(inter);

      if (Math.abs(rx) <= 90 && Math.abs(rz) <= 90) {
        for (const s of [-1, 1]) {
          const cw1 = new THREE.Mesh(cwGeo, cwMat);
          cw1.position.set(rx, 0.072, rz + s * (ROAD_WIDTH * 0.5 + 1.5));
          cw1.receiveShadow = true;
          scene.add(cw1);
        }
      }
    }
  }

  // Grand 4-lane Highways (N-S, E-W, and +-640 Ring Highway)
  const hwyLen = RING_ROAD * 2 + HIGHWAY_WIDTH;
  const hwyGeoV = track(new THREE.PlaneGeometry(HIGHWAY_WIDTH, hwyLen)).rotateX(-Math.PI / 2);
  const hwyGeoH = track(new THREE.PlaneGeometry(hwyLen, HIGHWAY_WIDTH)).rotateX(-Math.PI / 2);

  for (const rx of [-RING_ROAD, 0, RING_ROAD]) {
    const hv = new THREE.Mesh(hwyGeoV, hwyMatV);
    hv.position.set(rx, 0.05, 0);
    hv.receiveShadow = true;
    scene.add(hv);
  }
  for (const rz of [-RING_ROAD, 0, RING_ROAD]) {
    const hh = new THREE.Mesh(hwyGeoH, hwyMatH);
    hh.position.set(0, 0.055, rz);
    hh.receiveShadow = true;
    scene.add(hh);
  }

  // Coastal Boardwalk Pier extending straight out over the ocean with weathered timber planks!
  const pierDeckMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodDeck,
      bumpMap: textures.woodDeckBump,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const pierDeck = new THREE.Mesh(track(new THREE.BoxGeometry(285, 0.6, 20)), pierDeckMat);
  pierDeck.position.set(810, 0.0, 0);
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);
  for (let px = 720; px <= 940; px += 22) {
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(unitCyl, pierDeckMat);
      post.scale.set(0.28, 3.2, 0.28);
      post.position.set(px, -0.4, s * 9.5);
      scene.add(post);
      const bulb = new THREE.Mesh(unitBox, track(new THREE.MeshStandardMaterial({ color: 0xffe8b0, emissive: 0xffc86b, emissiveIntensity: 0.8 })));
      bulb.scale.set(0.32, 0.32, 0.32);
      bulb.position.set(px, 1.35, s * 9.5);
      scene.add(bulb);
    }
  }
  // End of pier overlook deck (connects seamlessly to the 45 km Ocean Mega Bridge!)
  const pierEnd = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.62, 34)), pierDeckMat);
  pierEnd.position.set(952, 0.02, 0);
  pierEnd.receiveShadow = true;
  scene.add(pierEnd);

  // ------------------------------------------------------------------
  // 4B. 90 KM STREAMING EXPRESSWAYS, OCEAN MEGA BRIDGE & 5 KM OUTPOSTS
  // ------------------------------------------------------------------
  const STRIP_LEN = 4200;
  const streamHwyVTex = track(textures.highwayV.clone());
  streamHwyVTex.needsUpdate = true;
  streamHwyVTex.repeat.set(1, STRIP_LEN / 16);
  const streamHwyVMat = track(hwyMatV.clone());
  streamHwyVMat.map = streamHwyVTex;

  const streamHwyHTex = track(textures.highwayH.clone());
  streamHwyHTex.needsUpdate = true;
  streamHwyHTex.repeat.set(STRIP_LEN / 16, 1);
  const streamHwyHMat = track(hwyMatH.clone());
  streamHwyHMat.map = streamHwyHTex;

  const extGeoV = track(new THREE.PlaneGeometry(HIGHWAY_WIDTH, STRIP_LEN)).rotateX(-Math.PI / 2);
  const extGeoH = track(new THREE.PlaneGeometry(STRIP_LEN, HIGHWAY_WIDTH)).rotateX(-Math.PI / 2);

  const extNorth = new THREE.Mesh(extGeoV, streamHwyVMat);
  extNorth.receiveShadow = true;
  extNorth.visible = false;
  scene.add(extNorth);

  const extSouth = new THREE.Mesh(extGeoV, streamHwyVMat);
  extSouth.receiveShadow = true;
  extSouth.visible = false;
  scene.add(extSouth);

  const extWest = new THREE.Mesh(extGeoH, streamHwyHMat);
  extWest.receiveShadow = true;
  extWest.visible = false;
  scene.add(extWest);

  // East Trans-Oceanic 45 km Mega Bridge streaming module (deck + steel rails + concrete pylons + night lights!)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.visible = false;
  const bridgeDeckMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.84, metalness: 0.1 }));
  const bridgeRailMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.65 }));
  const bridgeGlowMat = track(new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0x38bdf8, emissiveIntensity: 1.4 }));
  const bridgeDeck = new THREE.Mesh(track(new THREE.BoxGeometry(STRIP_LEN, 0.7, 26)), bridgeDeckMat);
  bridgeDeck.position.set(0, -0.05, 0);
  bridgeDeck.receiveShadow = true;
  bridgeGroup.add(bridgeDeck);
  const bridgeAsphalt = new THREE.Mesh(extGeoH, streamHwyHMat);
  bridgeAsphalt.position.set(0, 0.34, 0);
  bridgeAsphalt.receiveShadow = true;
  bridgeGroup.add(bridgeAsphalt);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(STRIP_LEN, 1.15, 0.6)), bridgeRailMat);
    rail.position.set(0, 0.82, s * 12.6);
    bridgeGroup.add(rail);
  }
  const pylonGeo = track(new THREE.BoxGeometry(3.2, 22, 2.2));
  const pylonCount = 26;
  const pylonInst = new THREE.InstancedMesh(pylonGeo, bridgeRailMat, pylonCount * 2);
  const bLampInst = new THREE.InstancedMesh(unitBox, bridgeGlowMat, pylonCount * 2);
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < pylonCount; i++) {
    const px = -STRIP_LEN * 0.5 + i * 168;
    for (let j = 0; j < 2; j++) {
      const s = j === 0 ? -1 : 1;
      const idx = i * 2 + j;
      bDummy.position.set(px, 4.5, s * 12.7);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      pylonInst.setMatrixAt(idx, bDummy.matrix);

      bDummy.position.set(px, 14.8, s * 12.7);
      bDummy.scale.set(1.2, 0.6, 1.2);
      bDummy.updateMatrix();
      bLampInst.setMatrixAt(idx, bDummy.matrix);
    }
  }
  bridgeGroup.add(pylonInst, bLampInst);
  scene.add(bridgeGroup);

  // Recycled 5 km Highway Rest Stops (overhead km marker gantry + fuel station bay!)
  const restGroup = new THREE.Group();
  restGroup.visible = false;
  const restCanopyMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const restRedMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8 }));
  const restGantryMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 }));
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(unitBox, restGantryMat);
    leg.scale.set(0.7, 9.6, 0.7);
    leg.position.set(s * 12.5, 4.8, 0);
    restGroup.add(leg);
  }
  const restBeam = new THREE.Mesh(unitBox, restGantryMat);
  restBeam.scale.set(26, 0.7, 0.7);
  restBeam.position.set(0, 8.8, 0);
  restGroup.add(restBeam);
  const restSignMat = track(new THREE.MeshBasicMaterial({ map: textures.makeRoadGantry('FREE FUEL', '5 KM OUTPOST', '90 KM HWY'), side: THREE.DoubleSide }));
  const restSignBoard = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 4.5)), restSignMat);
  restSignBoard.position.set(0, 8.8, 0.45);
  restGroup.add(restSignBoard);

  // Roadside Pull-in Fuel Bay
  const rPad = new THREE.Mesh(unitBox, track(new THREE.MeshStandardMaterial({ color: 0x3b424e, roughness: 0.85 })));
  rPad.scale.set(24, 0.16, 34);
  rPad.position.set(26, 0.08, 0);
  restGroup.add(rPad);
  const rRoof = new THREE.Mesh(unitBox, restCanopyMat);
  rRoof.scale.set(16, 1.0, 22);
  rRoof.position.set(26, 6.4, 0);
  restGroup.add(rRoof);
  const rStripe = new THREE.Mesh(unitBox, restRedMat);
  rStripe.scale.set(16.6, 0.5, 22.6);
  rStripe.position.set(26, 6.8, 0);
  restGroup.add(rStripe);
  for (const pz of [-6, 6]) {
    const rPole = new THREE.Mesh(unitBox, restCanopyMat);
    rPole.scale.set(0.9, 6.4, 0.9);
    rPole.position.set(26, 3.2, pz);
    restGroup.add(rPole);
  }
  scene.add(restGroup);
  let lastRestKey = '';

  const updateHighwayStreaming = (cx: number, cz: number) => {
    const snapZ = Math.round(cz / 64) * 64;
    const snapX = Math.round(cx / 64) * 64;

    const hwyEdge = RING_ROAD + HIGHWAY_WIDTH * 0.5;
    // North highway ribbon (-45000..-650, zero overlap with ring highway)
    if (cz < 1200) {
      extNorth.visible = true;
      const clampedZ = Math.min(-hwyEdge - STRIP_LEN * 0.5, Math.max(-WORLD_HALF_SIZE + STRIP_LEN * 0.5, snapZ));
      extNorth.position.set(0, 0.05, clampedZ);
    } else extNorth.visible = false;

    // South highway ribbon (+650..+45000, zero overlap with ring highway)
    if (cz > -1200) {
      extSouth.visible = true;
      const clampedZ = Math.max(hwyEdge + STRIP_LEN * 0.5, Math.min(WORLD_HALF_SIZE - STRIP_LEN * 0.5, snapZ));
      extSouth.position.set(0, 0.05, clampedZ);
    } else extSouth.visible = false;

    // West highway ribbon (-45000..-650, zero overlap with ring highway)
    if (cx < 1200) {
      extWest.visible = true;
      const clampedX = Math.min(-hwyEdge - STRIP_LEN * 0.5, Math.max(-WORLD_HALF_SIZE + STRIP_LEN * 0.5, snapX));
      extWest.position.set(clampedX, 0.055, 0);
    } else extWest.visible = false;

    // East Trans-Oceanic Mega Bridge (955..44600)
    if (cx > 200) {
      bridgeGroup.visible = true;
      const clampedX = Math.max(955 + STRIP_LEN * 0.5, Math.min(ISLAND_CENTER_X - STRIP_LEN * 0.5 + 80, snapX));
      bridgeGroup.position.set(clampedX, 0, 0);
    } else bridgeGroup.visible = false;

    // Keep animated ocean stretching endlessly with the player east of x = 745
    ocean.position.set(Math.max(745 + OCEAN_SIZE * 0.5, cx + 1200), OCEAN_LEVEL, cz);

    // Position the nearest 5 km Highway Rest Stop & dynamically paint its distance sign!
    let targetX = 0;
    let targetZ = 0;
    let rotY = 0;
    let kmNum = 0;
    let dirName = '';
    if (Math.abs(cz) >= 2600 && Math.abs(cx) < 1600) {
      const nearest = Math.round(cz / HIGHWAY_OUTPOST_INTERVAL) * HIGHWAY_OUTPOST_INTERVAL;
      if (Math.abs(nearest) >= HIGHWAY_OUTPOST_INTERVAL && Math.abs(nearest) < WORLD_HALF_SIZE - 500) {
        targetX = 0;
        targetZ = nearest;
        rotY = 0;
        kmNum = Math.round(Math.abs(nearest) / 1000);
        dirName = nearest < 0 ? 'ALPINE N' : 'CANYON S';
      }
    } else if (cx <= -2600 && Math.abs(cz) < 1600) {
      const nearest = Math.round(cx / HIGHWAY_OUTPOST_INTERVAL) * HIGHWAY_OUTPOST_INTERVAL;
      if (nearest <= -HIGHWAY_OUTPOST_INTERVAL && nearest > -WORLD_HALF_SIZE + 500) {
        targetX = nearest;
        targetZ = 0;
        rotY = Math.PI / 2;
        kmNum = Math.round(Math.abs(nearest) / 1000);
        dirName = 'BADLANDS W';
      }
    } else if (cx >= 7000 && cx < 42500 && Math.abs(cz) < 1600) {
      const nearest = Math.round(cx / 10000) * 10000;
      if (nearest >= 10000 && nearest <= 40000) {
        targetX = nearest;
        targetZ = 0;
        rotY = Math.PI / 2;
        kmNum = Math.round(nearest / 1000);
        dirName = 'BRIDGE E';
      }
    }

    if (kmNum > 0) {
      restGroup.visible = true;
      restGroup.position.set(targetX, 0, targetZ);
      restGroup.rotation.y = rotY;
      const key = `${dirName}_${kmNum}`;
      if (key !== lastRestKey) {
        lastRestKey = key;
        const oldMap = restSignMat.map;
        restSignMat.map = textures.makeRoadGantry('FUEL STOP', `${dirName} · ${kmNum} KM`, '90 KM HWY');
        restSignMat.needsUpdate = true;
        oldMap?.dispose();
      }
    } else {
      restGroup.visible = false;
    }
  };
  updateHighwayStreaming(0, 0);

  // 4 Permanent Endpoint Landmarks at the edges of the 90 km continent!
  buildHighwayGantry(scene, 0, -44600, 'END OF HWY', 'ALPINE PEAK 45 KM', 'TURN AROUND', textures, unitBox, track, colliders);
  buildHighwayGantry(scene, 0, 44600, 'END OF HWY', 'SALT FLATS 45 KM', 'TURN AROUND', textures, unitBox, track, colliders);
  buildHighwayGantry(scene, -44600, 0, 'END OF HWY', 'MESA RIDGE 45 KM', 'TURN AROUND', textures, unitBox, track, colliders, Math.PI / 2);

  // Horizon Island Tropical Resort Plaza at x = +44,600 m (end of the 45 km Ocean Mega Bridge!)
  const islPad = new THREE.Mesh(unitCyl, sidewalkMat);
  islPad.scale.set(ISLAND_RADIUS * 0.42, 0.35, ISLAND_RADIUS * 0.42);
  islPad.position.set(ISLAND_CENTER_X, 0.14, 0);
  islPad.receiveShadow = true;
  scene.add(islPad);
  buildGasStation(scene, ISLAND_CENTER_X + 60, -52, 'ISLAND FUEL', textures, unitBox, track, colliders, isSoftwareGl);
  buildLighthouse(scene, ISLAND_CENTER_X + 180, -120, unitCyl, track, colliders, isSoftwareGl);
  buildHighwayGantry(scene, ISLAND_CENTER_X - 240, 0, 'WELCOME TO', 'HORIZON ISLAND', '45 KM EAST', textures, unitBox, track, colliders, Math.PI / 2);

  // Coastal Lighthouse perched near the beach cliff
  buildLighthouse(scene, LIGHTHOUSE_POS.x, LIGHTHOUSE_POS.z, unitCyl, track, colliders, isSoftwareGl);

  // Euro Boulevard Grand Roundabout + Arc de Triomphe Monument
  buildEuroRoundabout(scene, ROUNDABOUT_POS.x, ROUNDABOUT_POS.z, plainAsphaltMat, sidewalkMat, unitBox, unitCyl, track, colliders, isSoftwareGl);

  // Race Circuit Loop + Red/White Apex Curbing + Pit Garages + Grandstand
  buildRaceCircuit(scene, CIRCUIT_CENTER.x, CIRCUIT_CENTER.z, plainAsphaltMat, textures, unitBox, track, colliders, isSoftwareGl);

  // Overhead Highway Toll Gate (z = 260 on x = 0) & Green Directional Gantry Signs
  buildTollGate(scene, 0, TOLL_GATE_Z, textures, unitBox, track, colliders, isSoftwareGl);
  buildHighwayGantry(scene, 0, -210, 'METRO MOTORS', 'EURO ARCH', 'COASTAL', textures, unitBox, track, colliders);
  buildHighwayGantry(scene, 0, 210, 'RACE CIRCUIT', 'DESERT TOLL', 'DOWNTOWN', textures, unitBox, track, colliders);
  buildHighwayGantry(scene, 240, 0, 'COASTAL', 'BEACH PIER', 'EXOTICS', textures, unitBox, track, colliders, Math.PI / 2);
  buildHighwayGantry(scene, -240, 0, 'DOWNTOWN', 'RING HWY', 'MOUNTAIN', textures, unitBox, track, colliders, Math.PI / 2);

  // ------------------------------------------------------------------
  // 5. FOUR WALK-IN CAR SIMULATOR 2 DEALERSHIPS (WITH DISPLAY CARS!)
  // ------------------------------------------------------------------
  for (const d of DEALERSHIPS) {
    buildDealershipShowroom(
      scene,
      d,
      textures,
      unitBox,
      unitCyl,
      track,
      colliders,
      showroomCars,
      showroomRigs,
      isSoftwareGl
    );
  }

  // ------------------------------------------------------------------
  // 6. THREE BIOME GAS STATIONS + PARKING PLAZA + STUNT PARKS + FERRIS WHEEL
  // ------------------------------------------------------------------
  for (const gs of GAS_STATIONS) {
    buildGasStation(scene, gs.x, gs.z, gs.label, textures, unitBox, track, colliders, isSoftwareGl);
  }

  // Central Parking Plaza & Meet Spot
  const lotGeo = track(new THREE.PlaneGeometry(72, 72)).rotateX(-Math.PI / 2);
  const lotMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.parkingLot,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.03,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const lot = new THREE.Mesh(lotGeo, lotMat);
  lot.position.set(PLAZA_POS.x, 0.09, PLAZA_POS.z);
  lot.receiveShadow = true;
  scene.add(lot);

  // Downtown & Desert Stunt Ramp Parks
  buildStuntPark(scene, RAMP_PARK_POS.x, RAMP_PARK_POS.z, track, ramps, isSoftwareGl);
  buildStuntPark(scene, DESERT_JUMP_POS.x, DESERT_JUMP_POS.z, track, ramps, isSoftwareGl);

  // Animated Ferris Wheel Landmark Park
  const ferrisWheel = buildFerrisWheelPark(scene, FERRIS_PARK_POS.x, FERRIS_PARK_POS.z, unitBox, unitCyl, track, colliders, isSoftwareGl);

  // Sculpted Stratified Red Rock Sandstone Mesas (tapered multi-tier canyon cliffs!)
  const mesaMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockStrata,
      bumpMap: textures.rockStrataBump,
      bumpScale: 0.85,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const mesaGeo = track(new THREE.CylinderGeometry(0.42, 0.56, 1, 11, 2));
  const mPos = mesaGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mPos.count; i++) {
    const vx = mPos.getX(i);
    const vy = mPos.getY(i);
    const vz = mPos.getZ(i);
    const jagged = 0.88 + 0.2 * Math.sin(vx * 7.3 + vz * 5.1) + 0.12 * Math.cos(vy * 6.0 + vx * 4.2);
    mPos.setX(i, vx * jagged);
    mPos.setZ(i, vz * jagged);
  }
  mesaGeo.computeVertexNormals();

  const mesaSpots: [number, number, number, number, number][] = [
    [-460, 440, 48, 34, 38],
    [-510, 260, 40, 42, 42],
    [-310, 790, 90, 56, 62],
    [-640, 820, 110, 68, 70],
    [-760, 410, 82, 50, 58],
  ];
  for (const [mx, mz, mw, mh, md] of mesaSpots) {
    const baseY = outerGroundHeightAt(mx, mz);
    const tier1 = new THREE.Mesh(mesaGeo, mesaMat);
    tier1.scale.set(mw, mh * 0.68, md);
    tier1.position.set(mx, baseY + mh * 0.3, mz);
    tier1.castShadow = !isSoftwareGl;
    tier1.receiveShadow = true;
    scene.add(tier1);
    const tier2 = new THREE.Mesh(mesaGeo, mesaMat);
    tier2.scale.set(mw * 0.72, mh * 0.48, md * 0.72);
    tier2.position.set(mx + mw * 0.05, baseY + mh * 0.72, mz);
    tier2.rotation.y = 0.7;
    tier2.castShadow = !isSoftwareGl;
    tier2.receiveShadow = true;
    scene.add(tier2);
    // Solid cliff collider matching exact mesa base footprint
    colliders.push({
      minX: mx - mw * 0.5,
      maxX: mx + mw * 0.5,
      minZ: mz - md * 0.5,
      maxZ: mz + md * 0.5,
    });
  }

  // ------------------------------------------------------------------
  // 7. COMPOSITE ARCHITECTURAL BUILDINGS (PODIUMS, SETBACKS, AWNINGS!)
  // ------------------------------------------------------------------
  const buildingMaterials = [
    track(
      new THREE.MeshStandardMaterial({
        map: textures.buildingGlass,
        emissiveMap: textures.buildingGlassEmissive,
        emissive: new THREE.Color(0xffe5b8),
        emissiveIntensity: 0.0,
        roughnessMap: textures.buildingGlassRough,
        bumpMap: textures.buildingGlassBump,
        bumpScale: 0.14,
        roughness: 0.85,
        metalness: 0.72,
        envMapIntensity: 1.85,
      })
    ),
    track(
      new THREE.MeshStandardMaterial({
        map: textures.buildingWarm,
        emissiveMap: textures.buildingWarmEmissive,
        emissive: new THREE.Color(0xffd796),
        emissiveIntensity: 0.0,
        roughnessMap: textures.buildingWarmRough,
        bumpMap: textures.buildingWarmBump,
        bumpScale: 0.18,
        roughness: 0.9,
        metalness: 0.24,
        envMapIntensity: 1.4,
      })
    ),
    track(
      new THREE.MeshStandardMaterial({
        map: textures.buildingSlate,
        emissiveMap: textures.buildingSlateEmissive,
        emissive: new THREE.Color(0xd2e9ff),
        emissiveIntensity: 0.0,
        roughnessMap: textures.buildingSlateRough,
        bumpMap: textures.buildingSlateBump,
        bumpScale: 0.16,
        roughness: 0.88,
        metalness: 0.44,
        envMapIntensity: 1.6,
      })
    ),
  ];
  const euroMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.buildingEuro,
      emissiveMap: textures.buildingEuroEmissive,
      emissive: new THREE.Color(0xffe1a3),
      emissiveIntensity: 0.0,
      roughnessMap: textures.buildingEuroRough,
      bumpMap: textures.buildingEuroBump,
      bumpScale: 0.2,
      roughness: 0.92,
      metalness: 0.16,
      envMapIntensity: 1.2,
    })
  );
  const podiumMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.22 }));
  const roofCapMat = track(new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.72, metalness: 0.25 }));
  const euroRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x454e5d, roughness: 0.58, metalness: 0.3 }));
  const hvacMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 }));
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }));

  const cityBlocks = [-135, -45, 45, 135];
  const blockPadGeo = track(new THREE.BoxGeometry(74, 0.22, 74));

  for (const bx of cityBlocks) {
    for (const bz of cityBlocks) {
      if (bx === -45 && bz === -45) continue; // Metro Motors dealership
      if (bx === 45 && bz === -45) continue; // Downtown Fuel
      if (bx === 45 && bz === 45) continue; // Parking Plaza
      if (bx === -135 && bz === 45) continue; // Stunt Park

      const pad = new THREE.Mesh(blockPadGeo, sidewalkMat);
      pad.position.set(bx, 0.03, bz);
      pad.receiveShadow = true;
      scene.add(pad);

      const curb = new THREE.Mesh(unitBox, curbMat);
      curb.scale.set(74.6, 0.14, 74.6);
      curb.position.set(bx, -0.02, bz);
      scene.add(curb);

      const seed = Math.abs(bx * 13 + bz * 29);
      const count = seed % 2 === 0 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const subSeed = seed + i * 19;
        const mat = buildingMaterials[subSeed % buildingMaterials.length];
        const w = count === 2 ? 25 : 21;
        const d = count === 2 ? 25 : 21;
        const h = Math.abs(bx) < 90 || Math.abs(bz) < 90 ? 32 + (subSeed % 46) : 18 + (subSeed % 28);
        const ox = count === 2 ? (i === 0 ? -16 : 16) : i === 0 ? -18 : i === 1 ? 18 : 0;
        const oz = count === 2 ? (i === 0 ? -12 : 12) : i < 2 ? -15 : 17;

        addCompositeTower(
          scene,
          bx + ox,
          bz + oz,
          w,
          h,
          d,
          mat,
          podiumMat,
          roofCapMat,
          hvacMat,
          unitBox,
          unitCyl,
          colliders,
          isSoftwareGl
        );
      }
    }
  }

  // European Boulevard Mansard Mid-Rise Buildings flanking (-135..-45 & +45..+135 at z = -360..-460)
  const euroSpots: [number, number][] = [
    [-125, -360], [-125, -450], [125, -450], [-85, -515], [85, -515],
  ];
  for (const [ex, ez] of euroSpots) {
    const pad = new THREE.Mesh(unitBox, sidewalkMat);
    pad.scale.set(44, 0.2, 44);
    pad.position.set(ex, 0.04, ez);
    pad.receiveShadow = true;
    scene.add(pad);

    const base = new THREE.Mesh(unitBox, podiumMat);
    base.scale.set(34, 4.5, 30);
    base.position.set(ex, 2.25, ez);
    base.castShadow = !isSoftwareGl;
    scene.add(base);

    const shaft = new THREE.Mesh(unitBox, euroMat);
    shaft.scale.set(32, 16, 28);
    shaft.position.set(ex, 12.2, ez);
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = true;
    scene.add(shaft);

    const mansard = new THREE.Mesh(unitBox, euroRoofMat);
    mansard.scale.set(33.5, 3.2, 29.5);
    mansard.position.set(ex, 21.8, ez);
    scene.add(mansard);

    colliders.push({ minX: ex - 17, maxX: ex + 17, minZ: ez - 15, maxZ: ez + 15 });
  }

  // ------------------------------------------------------------------
  // 8. INSTANCED STREETLAMPS, TRAFFIC SIGNALS, PALMS, PINES & DESERT ROCKS
  // ------------------------------------------------------------------
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.1, 0.16, 6.8, 8));
  const lampPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.72 }));
  const lampBulbGeo = track(new THREE.BoxGeometry(1.15, 0.22, 0.46));
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffd580,
      emissiveIntensity: 0.08,
      roughness: 0.15,
    })
  );

  const lampPositions: [number, number, number][] = [];
  for (let z = -590; z <= 590; z += 64) {
    if (Math.abs(z) < 20 || Math.abs(z - ROUNDABOUT_POS.z) < 62 || Math.abs(z - TOLL_GATE_Z) < 26) continue;
    lampPositions.push([HIGHWAY_WIDTH * 0.5 + 1.8, z, 0]);
    lampPositions.push([-HIGHWAY_WIDTH * 0.5 - 1.8, z, Math.PI]);
  }
  for (let x = -590; x <= 590; x += 72) {
    if (Math.abs(x) < 20) continue;
    lampPositions.push([x, HIGHWAY_WIDTH * 0.5 + 1.8, Math.PI / 2]);
    lampPositions.push([x, -HIGHWAY_WIDTH * 0.5 - 1.8, -Math.PI / 2]);
  }

  // ------------------------------------------------------------------
  // 7B. FOUR FULL SATELLITE CITIES ACROSS THE 90 KM WORLD!
  //     (Northport, Mirage City, Mesa Vista, Horizon Bay)
  // ------------------------------------------------------------------
  for (const city of OUTER_CITIES) {
    buildOuterCity(
      scene,
      city,
      plainAsphaltMat,
      sidewalkMat,
      curbMat,
      buildingMaterials,
      euroMat,
      podiumMat,
      roofCapMat,
      euroRoofMat,
      hvacMat,
      textures,
      unitBox,
      unitCyl,
      track,
      colliders,
      lampPositions,
      isSoftwareGl
    );
  }
  const lampPoolGeo = track(new THREE.PlaneGeometry(14, 14)).rotateX(-Math.PI / 2);
  const lampPoolMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.lampPool,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const poleInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampPositions.length);
  const bulbInst = new THREE.InstancedMesh(lampBulbGeo, lampBulbMat, lampPositions.length);
  const poolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampPositions.length);
  const dummy = new THREE.Object3D();
  lampPositions.forEach(([x, z, rotY], i) => {
    dummy.position.set(x, 3.4, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    const ox = rotY === 0 ? -0.62 : rotY === Math.PI ? 0.62 : 0;
    const oz = rotY === Math.PI / 2 ? -0.62 : rotY === -Math.PI / 2 ? 0.62 : 0;
    dummy.position.set(x + ox, 6.8, z + oz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x + ox * 2.2, 0.08, z + oz * 2.2);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poolInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  poolInst.computeBoundingSphere();
  scene.add(poleInst, bulbInst, poolInst);

  // Key Downtown Overhead Traffic Lights
  addTrafficLights(scene, 0, -90, unitBox, unitCyl, track);
  addTrafficLights(scene, 0, 90, unitBox, unitCyl, track);
  addTrafficLights(scene, 90, 0, unitBox, unitCyl, track);
  addTrafficLights(scene, -90, 0, unitBox, unitCyl, track);

  // Instanced Trees: Realistic 6-Frond Coastal Palms + 3-Tier Layered Alpine Pines
  const treeCount = 460;
  const trunkGeo = track(new THREE.CylinderGeometry(0.22, 0.38, 4.6, 8));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3f26, roughness: 0.94 }));
  const pineCanopyGeo = track(new THREE.ConeGeometry(2.8, 4.6, 8));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x2c5c2e, roughness: 0.88 }));

  // Sculpted curved arched palm frond blade
  const frondGeo = track(new THREE.BoxGeometry(0.55, 0.06, 3.8, 1, 1, 5));
  const fp = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const fz = fp.getZ(i) + 1.9; // 0..3.8 from trunk outward
    fp.setZ(i, fz);
    const t = fz / 3.8;
    fp.setY(i, fp.getY(i) + Math.sin(t * Math.PI * 0.78) * 0.85 - t * t * 1.15);
    fp.setX(i, fp.getX(i) * (1.0 - t * 0.72));
  }
  frondGeo.computeVertexNormals();
  const palmMat = track(new THREE.MeshStandardMaterial({ color: 0x3b7d33, roughness: 0.76 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const pineCanopies = new THREE.InstancedMesh(pineCanopyGeo, pineMat, treeCount * 3);
  const palmFronds = new THREE.InstancedMesh(frondGeo, palmMat, 180);
  const tint = new THREE.Color();

  let tIdx = 0;
  let pIdx = 0;
  let fIdx = 0;

  // Coastal palms along Beach Boulevard (x ~ 675..735) with radiating frond fans!
  for (let z = -540; z <= 540 && fIdx + 6 <= 180 && tIdx < treeCount; z += 48) {
    if (Math.abs(z) < 28) continue;
    const tx = 678 + ((Math.abs(z) * 7) % 34);
    const s = 1.0 + (Math.abs(z) % 3) * 0.14;
    const leanX = Math.sin(z * 0.05) * 0.11;
    dummy.position.set(tx, 3.4 * s, z);
    dummy.rotation.set(0, z, leanX);
    dummy.scale.set(0.68 * s, 1.55 * s, 0.68 * s);
    dummy.updateMatrix();
    trunks.setMatrixAt(tIdx++, dummy.matrix);

    const crownX = tx - Math.sin(leanX) * 3.4 * s;
    const crownY = 6.9 * s;
    for (let k = 0; k < 6; k++) {
      const yaw = (k * Math.PI * 2) / 6 + (z % 5) * 0.25;
      dummy.position.set(crownX, crownY, z);
      dummy.rotation.set(-0.18 + (k % 2) * 0.12, yaw, 0);
      dummy.scale.set(s * 0.96, s, s * 0.96);
      dummy.updateMatrix();
      palmFronds.setMatrixAt(fIdx, dummy.matrix);
      tint.setHSL(0.28 + (k % 3) * 0.015, 0.48, 0.34 + (k % 2) * 0.05);
      palmFronds.setColorAt(fIdx++, tint);
    }
  }

  // Mountain Pass & Outer Alpine Multi-Tier Pine Forest
  for (let i = 0; i < 1600 && pIdx + 3 < treeCount * 3 && tIdx < treeCount; i++) {
    const angle = i * 2.39996;
    const radius = i % 3 === 0 ? 390 + (i % 8) * 26 : 740 + (i % 14) * 32;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (tx > 660) continue;
    if (tz > 140 && tx < 180) continue;
    if (Math.abs(tx) < 690 && Math.abs(tz) < 690 && !(tx < -260 && tz < -260)) continue;
    if (Math.abs(Math.abs(tx) - RING_ROAD) < 42 || Math.abs(Math.abs(tz) - RING_ROAD) < 42) continue;

    const ty = outerGroundHeightAt(tx, tz);
    if (ty < -0.5) continue;
    const s = 0.95 + (i % 5) * 0.24;

    dummy.position.set(tx, ty + 2.2 * s, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(tIdx++, dummy.matrix);

    const baseHue = 0.31 + ((i % 5) - 2) * 0.014;
    const baseLight = 0.24 + (i % 4) * 0.032;
    for (let tier = 0; tier < 3; tier++) {
      const ts = 1.15 - tier * 0.28;
      dummy.position.set(tx, ty + (4.5 + tier * 2.35) * s, tz);
      dummy.rotation.set(0, i * 0.7 + tier * 0.52, 0);
      dummy.scale.set(s * ts, s * (1.05 - tier * 0.1), s * ts);
      dummy.updateMatrix();
      pineCanopies.setMatrixAt(pIdx, dummy.matrix);
      tint.setHSL(baseHue, 0.38, baseLight + tier * 0.035);
      pineCanopies.setColorAt(pIdx++, tint);
    }
  }
  trunks.count = tIdx;
  pineCanopies.count = pIdx;
  palmFronds.count = fIdx;
  trunks.computeBoundingSphere();
  pineCanopies.computeBoundingSphere();
  palmFronds.computeBoundingSphere();
  if (pineCanopies.instanceColor) pineCanopies.instanceColor.needsUpdate = true;
  if (palmFronds.instanceColor) palmFronds.instanceColor.needsUpdate = true;
  scene.add(trunks, pineCanopies, palmFronds);

  // ------------------------------------------------------------------
  // 9. 24 SPACED-OUT SOLID AI TRAFFIC CARS ACROSS ALL HIGHWAYS & CITY
  // ------------------------------------------------------------------
  const trafficPalette = [0xe2e8f0, 0x2563eb, 0x475569, 0xdc2626, 0x059669, 0xd97706, 0x0f172a, 0x7c3aed];
  const trafficConfigs: { axis: 'x' | 'z'; road: number; dir: 1 | -1; coord: number; speed: number; limit: number }[] = [
    // Central downtown & N-S highway (realistic city pace, faster out on 90 km open highway)
    { axis: 'z', road: 0, dir: -1, coord: -55, speed: 10.5, limit: 580 },
    { axis: 'z', road: 0, dir: 1, coord: -180, speed: 10.0, limit: 580 },
    { axis: 'z', road: 0, dir: -1, coord: 320, speed: 12.5, limit: 580 },
    { axis: 'z', road: 0, dir: 1, coord: 140, speed: 11.5, limit: 580 },
    // E-W Grand Highway (desert to coastal!)
    { axis: 'x', road: 0, dir: 1, coord: -110, speed: 11.0, limit: 590 },
    { axis: 'x', road: 0, dir: -1, coord: 160, speed: 11.5, limit: 590 },
    { axis: 'x', road: 0, dir: 1, coord: 380, speed: 13.0, limit: 590 },
    { axis: 'x', road: 0, dir: -1, coord: -340, speed: 12.5, limit: 590 },
    // Inner city avenues (calm urban speeds)
    { axis: 'z', road: 90, dir: 1, coord: -95, speed: 8.5, limit: 185 },
    { axis: 'z', road: -90, dir: -1, coord: 110, speed: 8.2, limit: 185 },
    { axis: 'x', road: 90, dir: -1, coord: 70, speed: 8.0, limit: 185 },
    { axis: 'x', road: -90, dir: 1, coord: -50, speed: 8.8, limit: 185 },
    // Outer Ring Highway loop traffic (realistic suburban highway pace)
    { axis: 'z', road: RING_ROAD, dir: -1, coord: -200, speed: 14.0, limit: 590 },
    { axis: 'z', road: RING_ROAD, dir: 1, coord: 240, speed: 13.5, limit: 590 },
    { axis: 'z', road: -RING_ROAD, dir: -1, coord: 180, speed: 13.5, limit: 590 },
    { axis: 'z', road: -RING_ROAD, dir: 1, coord: -260, speed: 14.2, limit: 590 },
    { axis: 'x', road: RING_ROAD, dir: 1, coord: -220, speed: 14.0, limit: 590 },
    { axis: 'x', road: RING_ROAD, dir: -1, coord: 300, speed: 13.6, limit: 590 },
    { axis: 'x', road: -RING_ROAD, dir: 1, coord: 120, speed: 13.8, limit: 590 },
    { axis: 'x', road: -RING_ROAD, dir: -1, coord: -340, speed: 14.2, limit: 590 },
  ];

  trafficConfigs.forEach((cfg, idx) => {
    const colorHex = trafficPalette[idx % trafficPalette.length];
    const { group, brakeMat, headMat } = createDetailedTrafficCar(colorHex, textures, track, isSoftwareGl);
    const lanePos = cfg.road + (cfg.road === 0 || Math.abs(cfg.road) === RING_ROAD ? 4.4 : 3.4) * cfg.dir;
    const x = cfg.axis === 'x' ? cfg.coord : lanePos;
    const z = cfg.axis === 'z' ? cfg.coord : lanePos;
    const heading =
      cfg.axis === 'z'
        ? cfg.dir === -1
          ? 0
          : Math.PI
        : cfg.dir === 1
        ? -Math.PI / 2
        : Math.PI / 2;
    group.position.set(x, 0, z);
    group.rotation.y = heading;
    scene.add(group);

    traffic.push({
      mesh: group,
      x,
      z,
      heading,
      axis: cfg.axis,
      lanePos,
      coord: cfg.coord,
      dir: cfg.dir,
      speed: cfg.speed,
      curSpeed: cfg.speed,
      knockVx: 0,
      knockVz: 0,
      brakeMat,
      headMat,
      halfW: 1.0,
      halfL: 2.25,
    });
  });

  // ------------------------------------------------------------------
  // 10. OPTIONAL MISSION BEACON (hidden by default!)
  // ------------------------------------------------------------------
  const missionMarker = new THREE.Group();
  const missionRingGeo = track(new THREE.RingGeometry(2.8, 3.6, 48)).rotateX(-Math.PI / 2);
  const missionRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const missionRing = new THREE.Mesh(missionRingGeo, missionRingMat);
  missionRing.position.y = 0.22;
  missionMarker.add(missionRing);

  const beaconGeo = track(new THREE.CylinderGeometry(0.2, 1.1, 18, 16, 1, true));
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.y = 9;
  missionMarker.add(beacon);
  missionMarker.visible = false;
  scene.add(missionMarker);

  // ------------------------------------------------------------------
  // 11. TIME-OF-DAY CONTROLLER (SYNCED SKY, OCEAN, FOG & LIGHTS)
  // ------------------------------------------------------------------
  const applyTimeOfDay = (tod: TimeOfDay) => {
    if (tod === 'day') {
      skyMat.uniforms.uTopColor.value.setHex(0x1652a8);
      skyMat.uniforms.uMidColor.value.setHex(0x3b8ce0);
      skyMat.uniforms.uHorizonColor.value.setHex(0x78baf2);
      skyMat.uniforms.uSunColor.value.setHex(0xfff1c4);
      skyMat.uniforms.uSunDir.value.set(0.56, 0.52, 0.42).normalize();
      skyMat.uniforms.uNightAmount.value = 0.0;
      oceanMat.uniforms.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
      oceanMat.uniforms.uSunColor.value.setHex(0xfff2c8);
      oceanMat.uniforms.uSkyColor.value.setHex(0x5ea8eb);
      scene.background = new THREE.Color(0x78baf2);
      scene.fog = null;
      hemi.color.setHex(0x9fd0ff);
      hemi.groundColor.setHex(0x4f4938);
      hemi.intensity = 0.78;
      sunLight.color.setHex(0xfff2d2);
      sunLight.intensity = 2.25;
      rimLight.color.setHex(0x70b4ff);
      rimLight.intensity = 0.56;
      lampBulbMat.emissiveIntensity = 0.04;
      lampPoolMat.opacity = 0.0;
      buildingMaterials.forEach((m) => (m.emissiveIntensity = 0.0));
      euroMat.emissiveIntensity = 0.0;
    } else if (tod === 'sunset') {
      skyMat.uniforms.uTopColor.value.setHex(0x1b2b5e);
      skyMat.uniforms.uMidColor.value.setHex(0xc85c3a);
      skyMat.uniforms.uHorizonColor.value.setHex(0xed9d5a);
      skyMat.uniforms.uSunColor.value.setHex(0xffc970);
      skyMat.uniforms.uSunDir.value.set(-0.78, 0.2, -0.42).normalize();
      skyMat.uniforms.uNightAmount.value = 0.15;
      oceanMat.uniforms.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
      oceanMat.uniforms.uSunColor.value.setHex(0xffbe72);
      oceanMat.uniforms.uSkyColor.value.setHex(0xd97d54);
      scene.background = new THREE.Color(0xd98752);
      scene.fog = null;
      hemi.color.setHex(0xffb480);
      hemi.groundColor.setHex(0x362a36);
      hemi.intensity = 0.74;
      sunLight.color.setHex(0xff9244);
      sunLight.intensity = 2.35;
      rimLight.color.setHex(0x6e82f5);
      rimLight.intensity = 0.62;
      lampBulbMat.emissiveIntensity = 1.9;
      lampPoolMat.opacity = 0.34;
      buildingMaterials.forEach((m) => (m.emissiveIntensity = 0.68));
      euroMat.emissiveIntensity = 0.62;
    } else {
      skyMat.uniforms.uTopColor.value.setHex(0x03060f);
      skyMat.uniforms.uMidColor.value.setHex(0x081022);
      skyMat.uniforms.uHorizonColor.value.setHex(0x14223d);
      skyMat.uniforms.uSunColor.value.setHex(0xbcd6ff);
      skyMat.uniforms.uSunDir.value.set(0.35, 0.58, -0.6).normalize();
      skyMat.uniforms.uNightAmount.value = 1.0;
      oceanMat.uniforms.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
      oceanMat.uniforms.uSunColor.value.setHex(0x9fc4f5);
      oceanMat.uniforms.uSkyColor.value.setHex(0x142442);
      scene.background = new THREE.Color(0x0b1426);
      scene.fog = null;
      hemi.color.setHex(0x2d4470);
      hemi.groundColor.setHex(0x0d1118);
      hemi.intensity = 0.64;
      sunLight.color.setHex(0x9fbef2);
      sunLight.intensity = 0.92;
      rimLight.color.setHex(0x38bdf8);
      rimLight.intensity = 0.48;
      lampBulbMat.emissiveIntensity = 3.4;
      lampPoolMat.opacity = 0.62;
      buildingMaterials.forEach((m) => (m.emissiveIntensity = 1.25));
      euroMat.emissiveIntensity = 1.1;
    }
  };
  applyTimeOfDay('day');

  const updateAnimated = (time: number, dt: number, centerX: number, centerZ: number) => {
    skyMat.uniforms.uTime.value = time;
    skyDome.position.set(centerX, 0, centerZ);
    oceanMat.uniforms.uTime.value = time;
    ferrisWheel.rotation.z += dt * 0.14;

    updateStreamingTerrain(centerX, centerZ);
    updateHighwayStreaming(centerX, centerZ);

    // Gently rotate Car Simulator 2 showroom turntables!
    for (let i = 0; i < showroomCars.length; i++) {
      showroomCars[i].turntable.rotation.y += dt * 0.32;
    }
  };

  const updateTraffic = (dt: number, playerX: number, playerZ: number, night: boolean) => {
    const farFromCity = Math.abs(playerX) > 780 || Math.abs(playerZ) > 780;
    for (let i = 0; i < traffic.length; i++) {
      const tc = traffic[i];
      const onMainAxis = Math.abs(tc.lanePos) < 12;
      const limit = onMainAxis && farFromCity ? WORLD_HALF_SIZE - 400 : Math.abs(tc.lanePos) > 200 ? 590 : 185;
      tc.knockVx *= Math.exp(-5.5 * dt);
      tc.knockVz *= Math.exp(-5.5 * dt);

      const dxP = playerX - tc.x;
      const dzP = playerZ - tc.z;
      const forwardX = -Math.sin(tc.heading);
      const forwardZ = -Math.cos(tc.heading);
      const aheadProj = dxP * forwardX + dzP * forwardZ;
      const sideProj = Math.abs(-dxP * forwardZ + dzP * forwardX);
      let blocked = aheadProj > 0 && aheadProj < 14 && sideProj < 3.2;

      if (!blocked) {
        for (let j = 0; j < traffic.length; j++) {
          if (i === j) continue;
          const other = traffic[j];
          const dxO = other.x - tc.x;
          const dzO = other.z - tc.z;
          const oAhead = dxO * forwardX + dzO * forwardZ;
          const oSide = Math.abs(-dxO * forwardZ + dzO * forwardX);
          if (oAhead > 0 && oAhead < 11.5 && oSide < 2.6) {
            blocked = true;
            break;
          }
        }
      }

      let targetSpd = blocked ? 0 : tc.speed;
      if (!blocked) {
        if (onMainAxis && farFromCity) {
          // Open 90 km highway cruising speed
          targetSpd = tc.speed * 1.48;
        } else if (Math.abs(tc.lanePos) > 200) {
          // Smoothly brake before the 4 outer Ring Highway corners
          const nearCorner = Math.abs(tc.coord) > 515;
          if (nearCorner) targetSpd = Math.min(targetSpd, 6.2);
        } else {
          // Realistic slowdown through downtown intersections
          const nearCenter = Math.abs(tc.coord) < 22;
          const nearAve = Math.abs(Math.abs(tc.coord) - 90) < 18;
          if (nearCenter || nearAve) targetSpd = Math.min(targetSpd, 6.0);
        }
      }

      const prevSpd = tc.curSpeed;
      tc.curSpeed = THREE.MathUtils.damp(tc.curSpeed, targetSpd, blocked ? 5.5 : 3.2, dt);
      const isBraking = tc.curSpeed < prevSpd - 0.15 * dt * 10 || tc.curSpeed < targetSpd * 0.55 || blocked;

      tc.coord += tc.dir * tc.curSpeed * dt;

      // Keep main-axis highway traffic cruising right around you across the entire 90 km world!
      if (onMainAxis && farFromCity) {
        const refCoord = tc.axis === 'x' ? playerX : playerZ;
        if (tc.coord - refCoord > 700) tc.coord = refCoord - 650;
        if (tc.coord - refCoord < -700) tc.coord = refCoord + 650;
      }
      if (tc.coord > limit) tc.coord = -limit;
      if (tc.coord < -limit) tc.coord = limit;

      const desiredX = tc.axis === 'x' ? tc.coord : tc.lanePos;
      const desiredZ = tc.axis === 'z' ? tc.coord : tc.lanePos;
      tc.x = THREE.MathUtils.damp(tc.x + tc.knockVx * dt, desiredX, 3.0, dt);
      tc.z = THREE.MathUtils.damp(tc.z + tc.knockVz * dt, desiredZ, 3.0, dt);

      tc.mesh.position.set(tc.x, 0, tc.z);
      tc.mesh.rotation.y = tc.heading;
      tc.mesh.rotation.x = THREE.MathUtils.damp(
        tc.mesh.rotation.x,
        isBraking && tc.curSpeed > 0.6 ? -0.028 : 0,
        8,
        dt
      );
      tc.brakeMat.emissiveIntensity = isBraking ? 2.6 : night ? 0.9 : 0.25;
      tc.headMat.emissiveIntensity = night ? 2.8 : 1.1;
    }
  };

  const setMissionMarker = (
    visible: boolean,
    x: number,
    z: number,
    radius: number,
    colorHex = 0x10b981
  ) => {
    missionMarker.visible = visible;
    missionMarker.position.set(x, 0, z);
    missionRing.scale.setScalar(Math.max(0.6, radius / 3.0));
    missionRingMat.color.setHex(colorHex);
    beaconMat.color.setHex(colorHex);
  };

  return {
    colliders,
    ramps,
    traffic,
    showroomCars,
    sunLight,
    missionMarker,
    missionRing,
    applyTimeOfDay,
    updateAnimated,
    updateTraffic,
    setMissionMarker,
    dispose: () => {
      showroomRigs.forEach((r) => r.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ------------------------------------------------------------------
// COMPOSITE MULTI-PART BUILDING HELPER (NO BARE BOXES!)
// ------------------------------------------------------------------
function addCompositeTower(
  scene: THREE.Scene,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  facadeMat: THREE.Material,
  podiumMat: THREE.Material,
  capMat: THREE.Material,
  hvacMat: THREE.Material,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  // Wider lobby podium base
  const podium = new THREE.Mesh(unitBox, podiumMat);
  podium.scale.set(w + 2.2, 4.6, d + 2.2);
  podium.position.set(x, 2.3, z);
  podium.castShadow = !isSoftwareGl;
  podium.receiveShadow = true;
  scene.add(podium);

  // Main glazed shaft
  const shaftH = h - 4.2;
  const shaft = new THREE.Mesh(unitBox, facadeMat);
  shaft.scale.set(w, shaftH, d);
  shaft.position.set(x, 4.4 + shaftH * 0.5, z);
  shaft.castShadow = !isSoftwareGl;
  shaft.receiveShadow = true;
  scene.add(shaft);

  // Upper setback tier on taller towers for authentic skyline silhouettes
  let topY = h + 0.2;
  if (h > 44) {
    const tierH = 9.5;
    const tier = new THREE.Mesh(unitBox, facadeMat);
    tier.scale.set(w * 0.72, tierH, d * 0.72);
    tier.position.set(x, h + tierH * 0.5, z);
    scene.add(tier);
    topY = h + tierH;

    const cap = new THREE.Mesh(unitBox, capMat);
    cap.scale.set(w * 0.76, 1.0, d * 0.76);
    cap.position.set(x, topY + 0.5, z);
    scene.add(cap);

    const spire = new THREE.Mesh(unitCyl, hvacMat);
    spire.scale.set(0.24, 11, 0.24);
    spire.position.set(x, topY + 6.5, z);
    scene.add(spire);
  } else {
    const cap = new THREE.Mesh(unitBox, capMat);
    cap.scale.set(w + 1.0, 1.1, d + 1.0);
    cap.position.set(x, topY + 0.3, z);
    scene.add(cap);
  }

  // Rooftop mechanical unit
  const hvac = new THREE.Mesh(unitBox, hvacMat);
  hvac.scale.set(w * 0.3, 2.4, d * 0.3);
  hvac.position.set(x - w * 0.14, topY + 1.6, z + d * 0.12);
  scene.add(hvac);

  colliders.push({
    minX: x - w * 0.5 - 1.0,
    maxX: x + w * 0.5 + 1.0,
    minZ: z - d * 0.5 - 1.0,
    maxZ: z + d * 0.5 + 1.0,
  });
}

// ------------------------------------------------------------------
// WALK-IN CAR SIMULATOR 2 DEALERSHIP SHOWROOM
// ------------------------------------------------------------------
function buildDealershipShowroom(
  scene: THREE.Scene,
  def: DealershipDef,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  showroomCars: ShowroomCarEntry[],
  showroomRigs: CarRig[],
  isSoftwareGl: boolean
) {
  const group = new THREE.Group();
  const rotY =
    def.facing === 'south'
      ? 0
      : def.facing === 'east'
      ? Math.PI / 2
      : def.facing === 'north'
      ? Math.PI
      : -Math.PI / 2;
  group.position.set(def.x, 0, def.z);
  group.rotation.y = rotY;
  scene.add(group);

  const floorTex =
    def.id === 'exotic'
      ? textures.showroomWhite
      : def.id === 'offroad'
      ? textures.showroomWarm
      : textures.showroomDark;
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughnessMap: textures.showroomRough,
      roughness: 0.72,
      metalness: def.id === 'exotic' ? 0.25 : 0.46,
      envMapIntensity: 1.9,
    })
  );
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: def.id === 'exotic' ? 0xf1f5f9 : 0x1e2530,
      roughness: 0.36,
      metalness: 0.28,
    })
  );
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.accentHex),
      emissive: new THREE.Color(def.accentHex),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );
  const signMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.makeSign(def.name, def.subtitle, def.accentHex),
    })
  );

  // Exterior concrete apron + polished showroom floor
  const apron = new THREE.Mesh(unitBox, track(new THREE.MeshStandardMaterial({ color: 0x3a414d, roughness: 0.82 })));
  apron.scale.set(52, 0.14, 46);
  apron.position.set(0, 0.05, 4);
  apron.receiveShadow = true;
  group.add(apron);

  const floor = new THREE.Mesh(unitBox, floorMat);
  floor.scale.set(42, 0.26, 30);
  floor.position.set(0, 0.13, -1);
  floor.receiveShadow = true;
  group.add(floor);

  // Back wall + left/right side partial glass walls (wide open front so players walk/drive right inside!)
  const backWall = new THREE.Mesh(unitBox, wallMat);
  backWall.scale.set(42, 9.2, 1.4);
  backWall.position.set(0, 4.6, -15.3);
  backWall.castShadow = !isSoftwareGl;
  group.add(backWall);

  const sideGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x9dd8ff,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.2,
      depthWrite: false,
    })
  );
  for (const s of [-1, 1]) {
    const pillarFront = new THREE.Mesh(unitBox, wallMat);
    pillarFront.scale.set(1.5, 9.2, 1.5);
    pillarFront.position.set(s * 20.2, 4.6, 12.2);
    group.add(pillarFront);

    const glassWall = new THREE.Mesh(unitBox, sideGlassMat);
    glassWall.scale.set(0.22, 8.2, 26);
    glassWall.position.set(s * 20.2, 4.3, -1.6);
    group.add(glassWall);
  }

  // Roof + LED Ceiling Strips + Big Exterior Fascia Signboard
  const roof = new THREE.Mesh(unitBox, roofMat);
  roof.scale.set(43.5, 1.2, 32);
  roof.position.set(0, 9.5, -1);
  roof.castShadow = !isSoftwareGl;
  group.add(roof);

  for (const lz of [-9, -1, 7]) {
    const strip = new THREE.Mesh(unitBox, accentMat);
    strip.scale.set(34, 0.22, 0.52);
    strip.position.set(0, 8.82, lz);
    group.add(strip);
  }

  const fascia = new THREE.Mesh(unitBox, accentMat);
  fascia.scale.set(44, 0.45, 0.45);
  fascia.position.set(0, 10.1, 15.1);
  group.add(fascia);

  const signBoard = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 6.2)), signMat);
  signBoard.position.set(0, 13.0, 14.9);
  group.add(signBoard);

  // Solid rotated colliders for back wall, both side glass walls & front corner pillars (front entrance stays open!)
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx: number, lz: number) => ({
    x: def.x + lx * cos + lz * sin,
    z: def.z - lx * sin + lz * cos,
  });
  const addLocalBox = (minLx: number, maxLx: number, minLz: number, maxLz: number) => {
    const p1 = toWorld(minLx, minLz);
    const p2 = toWorld(maxLx, minLz);
    const p3 = toWorld(minLx, maxLz);
    const p4 = toWorld(maxLx, maxLz);
    colliders.push({
      minX: Math.min(p1.x, p2.x, p3.x, p4.x),
      maxX: Math.max(p1.x, p2.x, p3.x, p4.x),
      minZ: Math.min(p1.z, p2.z, p3.z, p4.z),
      maxZ: Math.max(p1.z, p2.z, p3.z, p4.z),
    });
  };
  addLocalBox(-21, 21, -16.2, -14.4); // back wall
  for (const s of [-1, 1]) {
    addLocalBox(s * 20.2 - 0.35, s * 20.2 + 0.35, -14.6, 11.4); // side glass wall
    addLocalBox(s * 20.2 - 0.75, s * 20.2 + 0.75, 11.45, 12.95); // front corner pillar
  }

  // 2 Rotating Display Turntables + Actual Sculpted Cars + Spec Placard Stands!
  const plinthMat = track(new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.22, metalness: 0.55 }));
  const rimRingGeo = track(new THREE.RingGeometry(3.2, 3.45, 42)).rotateX(-Math.PI / 2);

  def.cars.forEach((carId, i) => {
    const lx = i === 0 ? -9.5 : 9.5;
    const lz = -1.5;

    const plinth = new THREE.Mesh(unitCyl, plinthMat);
    plinth.scale.set(3.4, 0.28, 3.4);
    plinth.position.set(lx, 0.36, lz);
    group.add(plinth);

    const glowRing = new THREE.Mesh(
      rimRingGeo,
      track(new THREE.MeshBasicMaterial({ color: new THREE.Color(def.accentHex), side: THREE.DoubleSide }))
    );
    glowRing.position.set(lx, 0.51, lz);
    group.add(glowRing);

    const turntable = new THREE.Group();
    turntable.position.set(lx, 0.5, lz);
    turntable.rotation.y = i === 0 ? 0.5 : -0.5;
    group.add(turntable);

    const spec = getCarSpec(carId);
    const rig = buildCarRig(carId, getDefaultTuning(carId), textures, isSoftwareGl, true);
    turntable.add(rig.root);
    showroomRigs.push(rig);

    // Floating angled Spec & Price Placard Stand in front of each car
    const priceLabel = spec.price === 0 ? 'FREE STARTER' : `$${spec.price.toLocaleString()}`;
    const placardTex = textures.makeCarPlacard(spec.name, spec.category, priceLabel, def.accentHex);
    const placardMat = track(new THREE.MeshBasicMaterial({ map: placardTex }));
    const stand = new THREE.Mesh(unitCyl, plinthMat);
    stand.scale.set(0.08, 1.35, 0.08);
    stand.position.set(lx, 0.9, lz + 4.3);
    group.add(stand);

    const card = new THREE.Mesh(track(new THREE.PlaneGeometry(2.8, 1.32)), placardMat);
    card.position.set(lx, 1.65, lz + 4.32);
    card.rotation.x = -0.35;
    group.add(card);

    const wp = toWorld(lx, lz);
    showroomCars.push({
      carId,
      dealershipId: def.id,
      dealershipName: def.name,
      worldX: wp.x,
      worldZ: wp.z,
      turntable,
      rig,
    });
  });
}

// ------------------------------------------------------------------
// EURO BOULEVARD GRAND ROUNDABOUT & ARC DE TRIOMPHE MONUMENT
// ------------------------------------------------------------------
function buildEuroRoundabout(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  roadMat: THREE.Material,
  sidewalkMat: THREE.Material,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  const ring = new THREE.Mesh(track(new THREE.RingGeometry(28, 52, 64)).rotateX(-Math.PI / 2), roadMat);
  ring.position.set(cx, 0.068, cz);
  ring.receiveShadow = true;
  scene.add(ring);

  const plaza = new THREE.Mesh(unitCyl, sidewalkMat);
  plaza.scale.set(27.5, 0.34, 27.5);
  plaza.position.set(cx, 0.17, cz);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0xded3be, roughness: 0.78 }));
  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0xc2b299, roughness: 0.65 }));

  // Classic Arc de Triomphe silhouette
  for (const s of [-1, 1]) {
    const pier = new THREE.Mesh(unitBox, stoneMat);
    pier.scale.set(6.5, 16, 10);
    pier.position.set(cx + s * 7.8, 8.2, cz);
    pier.castShadow = !isSoftwareGl;
    scene.add(pier);
  }
  const entablature = new THREE.Mesh(unitBox, stoneMat);
  entablature.scale.set(24, 6.2, 11.2);
  entablature.position.set(cx, 19.2, cz);
  entablature.castShadow = !isSoftwareGl;
  scene.add(entablature);

  const cornice = new THREE.Mesh(unitBox, trimMat);
  cornice.scale.set(25.4, 1.4, 12.6);
  cornice.position.set(cx, 22.8, cz);
  scene.add(cornice);

  // Decorative glowing fountain ring inside roundabout
  const waterMat = track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.1 }));
  const pool = new THREE.Mesh(unitCyl, waterMat);
  pool.scale.set(20, 0.18, 20);
  pool.position.set(cx, 0.35, cz);
  scene.add(pool);

  // Two exact pier colliders so you can drive cleanly right through the center arch opening!
  colliders.push({ minX: cx - 11.05, maxX: cx - 4.55, minZ: cz - 5.0, maxZ: cz + 5.0 });
  colliders.push({ minX: cx + 4.55, maxX: cx + 11.05, minZ: cz - 5.0, maxZ: cz + 5.0 });
}

// ------------------------------------------------------------------
// RACE CIRCUIT, RED/WHITE APEX CURBING, PIT GARAGES & GRANDSTAND
// ------------------------------------------------------------------
function buildRaceCircuit(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  roadMat: THREE.Material,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  // Elliptical asphalt track ring
  const segs = 64;
  const rxOut = 175;
  const rzOut = 135;
  const rxIn = 132;
  const rzIn = 100;

  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * rxOut;
    const y = Math.sin(a) * rzOut;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * rxIn;
    const y = Math.sin(a) * rzIn;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  shape.holes.push(hole);

  const trackGeo = track(new THREE.ShapeGeometry(shape, 1)).rotateX(-Math.PI / 2);
  const trackMesh = new THREE.Mesh(trackGeo, roadMat);
  trackMesh.position.set(cx, 0.08, cz);
  trackMesh.receiveShadow = true;
  scene.add(trackMesh);

  // Red & white painted rumble curbing strip along inner/outer apex
  const curbMat = track(new THREE.MeshStandardMaterial({ map: textures.rumbleStrip, roughness: 0.72 }));
  const curbOut = new THREE.Mesh(track(new THREE.TorusGeometry(154, 1.4, 6, 64)).rotateX(Math.PI / 2), curbMat);
  curbOut.scale.set(1.13, 0.14, 0.87);
  curbOut.position.set(cx, 0.09, cz);
  curbOut.visible = false; // replaced below with crisp segmented outer curbing
  const innerCurb = new THREE.Mesh(unitBox, curbMat);
  innerCurb.scale.set(110, 0.14, 2.2);
  innerCurb.position.set(cx, 0.09, cz - 134);
  scene.add(innerCurb);

  // Starting Grid Gantry + Grandstand + Pit Garages
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 }));
  const standMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }));
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }));

  const gantryZ = cz - 118;
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(unitBox, steelMat);
    leg.scale.set(1.6, 10, 1.6);
    leg.position.set(cx, 5, gantryZ + s * 22);
    scene.add(leg);
    colliders.push({
      minX: cx - 0.8,
      maxX: cx + 0.8,
      minZ: gantryZ + s * 22 - 0.8,
      maxZ: gantryZ + s * 22 + 0.8,
    });
  }
  const beam = new THREE.Mesh(unitBox, steelMat);
  beam.scale.set(2.4, 2.2, 46);
  beam.position.set(cx, 10.2, gantryZ);
  scene.add(beam);
  const sign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(24, 5.2)),
    track(new THREE.MeshBasicMaterial({ map: textures.makeSign('APEX CIRCUIT', 'START / FINISH', '#EF4444') }))
  );
  sign.position.set(cx - 1.3, 10.2, gantryZ);
  sign.rotation.y = -Math.PI / 2;
  scene.add(sign);

  // Grandstand overlooking the main straight
  const stand = new THREE.Mesh(unitBox, standMat);
  stand.scale.set(76, 11, 16);
  stand.position.set(cx, 5.5, cz - 156);
  stand.castShadow = !isSoftwareGl;
  scene.add(stand);
  const canopy = new THREE.Mesh(unitBox, roofMat);
  canopy.scale.set(80, 1.2, 20);
  canopy.position.set(cx, 13.5, cz - 156);
  scene.add(canopy);
  colliders.push({ minX: cx - 38, maxX: cx + 38, minZ: cz - 164, maxZ: cz - 148 });
}

// ------------------------------------------------------------------
// HIGHWAY TOLL GATE & OVERHEAD DIRECTIONAL GANTRY SIGNS
// ------------------------------------------------------------------
function buildTollGate(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.6 }));
  const boothMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.35 }));

  const roof = new THREE.Mesh(unitBox, canopyMat);
  roof.scale.set(32, 1.8, 12);
  roof.position.set(cx, 7.6, cz);
  roof.castShadow = !isSoftwareGl;
  scene.add(roof);

  const fascia = new THREE.Mesh(unitBox, stripeMat);
  fascia.scale.set(32.6, 0.55, 12.4);
  fascia.position.set(cx, 8.2, cz);
  scene.add(fascia);

  const sign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(18, 4.2)),
    track(new THREE.MeshBasicMaterial({ map: textures.makeSign('DESERT TOLL PLAZA', 'OPEN LANES · FREE PASS', '#F59E0B') }))
  );
  sign.position.set(cx, 10.6, cz - 5.9);
  sign.rotation.y = Math.PI;
  scene.add(sign);

  // Outer piers + center divider (leaving wide drive-through lanes!)
  for (const lx of [-13.5, 0, 13.5]) {
    const boothW = lx === 0 ? 1.8 : 3.2;
    const booth = new THREE.Mesh(unitBox, boothMat);
    booth.scale.set(boothW, 6.8, 4.6);
    booth.position.set(cx + lx, 3.4, cz);
    scene.add(booth);
    colliders.push({
      minX: cx + lx - boothW * 0.5,
      maxX: cx + lx + boothW * 0.5,
      minZ: cz - 2.3,
      maxZ: cz + 2.3,
    });
  }
}

function buildHighwayGantry(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  left: string,
  center: string,
  right: string,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  rotY = 0
) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = rotY;
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 }));
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(unitBox, steelMat);
    p.scale.set(0.65, 9.6, 0.65);
    p.position.set(s * 12.2, 4.8, 0);
    g.add(p);
    const wx = cx + s * 12.2 * cos;
    const wz = cz - s * 12.2 * sin;
    colliders.push({ minX: wx - 0.42, maxX: wx + 0.42, minZ: wz - 0.42, maxZ: wz + 0.42 });
  }
  const beam = new THREE.Mesh(unitBox, steelMat);
  beam.scale.set(25, 0.65, 0.65);
  beam.position.set(0, 8.6, 0);
  g.add(beam);

  const board = new THREE.Mesh(
    track(new THREE.PlaneGeometry(18, 4.5)),
    track(new THREE.MeshBasicMaterial({ map: textures.makeRoadGantry(left, center, right), side: THREE.DoubleSide }))
  );
  board.position.set(0, 8.6, 0.45);
  g.add(board);
  scene.add(g);
}

// ------------------------------------------------------------------
// COASTAL LIGHTHOUSE, FERRIS WHEEL PARK, GAS STATIONS & STUNT RAMPS
// ------------------------------------------------------------------
function buildLighthouse(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
  const redMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  const beaconMat = track(new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffdf80, emissiveIntensity: 2.2 }));

  for (let i = 0; i < 4; i++) {
    const r = 4.2 - i * 0.5;
    const band = new THREE.Mesh(unitCyl, i % 2 === 0 ? whiteMat : redMat);
    band.scale.set(r, 6.2, r);
    band.position.set(cx, 3.1 + i * 6.0, cz);
    band.castShadow = !isSoftwareGl;
    scene.add(band);
  }
  const lamp = new THREE.Mesh(unitCyl, beaconMat);
  lamp.scale.set(2.0, 2.8, 2.0);
  lamp.position.set(cx, 25.6, cz);
  scene.add(lamp);
  const cap = new THREE.Mesh(unitCyl, redMat);
  cap.scale.set(2.4, 2.2, 2.4);
  cap.position.set(cx, 27.9, cz);
  scene.add(cap);

  colliders.push({ minX: cx - 4.4, maxX: cx + 4.4, minZ: cz - 4.4, maxZ: cz + 4.4 });
}

function buildFerrisWheelPark(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.6 }));
  const legMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.6 }));

  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(unitBox, legMat);
    leg.scale.set(1.2, 26, 1.2);
    leg.position.set(cx + s * 6, 12.2, cz);
    leg.rotation.z = s * 0.2;
    scene.add(leg);
  }

  const wheel = new THREE.Group();
  wheel.position.set(cx, 24, cz);
  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(18, 0.55, 8, 32)), steelMat);
  wheel.add(rim);

  const gondolaColors = [0xef4444, 0xf59e0b, 0x06b6d4, 0x10b981];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(unitCyl, steelMat);
    spoke.scale.set(0.18, 36, 0.18);
    spoke.rotation.z = a;
    wheel.add(spoke);

    const gMat = track(new THREE.MeshStandardMaterial({ color: gondolaColors[i % 4], emissive: gondolaColors[i % 4], emissiveIntensity: 0.35 }));
    const cabin = new THREE.Mesh(unitBox, gMat);
    cabin.scale.set(2.1, 2.1, 2.4);
    cabin.position.set(Math.cos(a) * 18, Math.sin(a) * 18, 0);
    cabin.castShadow = !isSoftwareGl;
    wheel.add(cabin);
  }
  scene.add(wheel);
  // Two exact leg colliders instead of one solid invisible wall blocking under the wheel
  colliders.push({ minX: cx - 7.1, maxX: cx - 4.9, minZ: cz - 0.9, maxZ: cz + 0.9 });
  colliders.push({ minX: cx + 4.9, maxX: cx + 7.1, minZ: cz - 0.9, maxZ: cz + 0.9 });
  return wheel;
}

function buildGasStation(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  label: string,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  isSoftwareGl: boolean
) {
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const redMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.75, roughness: 0.25 }));
  const pumpMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.3 }));

  const pad = new THREE.Mesh(unitBox, track(new THREE.MeshStandardMaterial({ color: 0x3b424e, roughness: 0.85 })));
  pad.scale.set(42, 0.14, 30);
  pad.position.set(cx, 0.05, cz);
  pad.receiveShadow = true;
  scene.add(pad);

  const canopy = new THREE.Mesh(unitBox, canopyMat);
  canopy.scale.set(32, 1.25, 19);
  canopy.position.set(cx, 6.6, cz);
  canopy.castShadow = !isSoftwareGl;
  scene.add(canopy);

  const fascia = new THREE.Mesh(unitBox, redMat);
  fascia.scale.set(32.5, 0.55, 19.5);
  fascia.position.set(cx, 7.05, cz);
  scene.add(fascia);

  const sign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(18, 4.2)),
    track(new THREE.MeshBasicMaterial({ map: textures.makeSign(label, 'FUEL · REFILL (F)', '#EF4444') }))
  );
  sign.position.set(cx, 9.6, cz + 9.6);
  scene.add(sign);

  for (const sx of [-11.5, 11.5]) {
    const pole = new THREE.Mesh(unitBox, canopyMat);
    pole.scale.set(1.0, 6.6, 1.0);
    pole.position.set(cx + sx, 3.3, cz);
    scene.add(pole);
    colliders.push({ minX: cx + sx - 0.5, maxX: cx + sx + 0.5, minZ: cz - 0.5, maxZ: cz + 0.5 });
  }

  for (const px of [-5.2, 5.2]) {
    const island = new THREE.Mesh(unitBox, pumpMat);
    island.scale.set(1.7, 2.1, 1.15);
    island.position.set(cx + px, 1.05, cz);
    scene.add(island);
    const screen = new THREE.Mesh(
      unitBox,
      track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.0 }))
    );
    screen.scale.set(0.95, 0.58, 1.2);
    screen.position.set(cx + px, 1.5, cz);
    scene.add(screen);
    colliders.push({ minX: cx + px - 0.85, maxX: cx + px + 0.85, minZ: cz - 0.58, maxZ: cz + 0.58 });
  }
}

function buildStuntPark(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
  ramps: StuntRamp[],
  isSoftwareGl: boolean
) {
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 }));
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.55, roughness: 0.4 }));

  const createRampMesh = (rx: number, rz: number, w: number, l: number, h: number, dir: 'north' | 'east') => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(l, 0);
    shape.lineTo(l, h);
    shape.closePath();
    const geo = track(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }));
    geo.translate(-l * 0.5, 0, -w * 0.5);
    const mesh = new THREE.Mesh(geo, concreteMat);
    if (dir === 'north') mesh.rotation.y = Math.PI / 2;
    mesh.position.set(rx, 0.08, rz);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const lip = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.16, 0.72)), stripeMat);
    if (dir === 'north') lip.position.set(rx, h + 0.08, rz - l * 0.46);
    else {
      lip.rotation.y = Math.PI / 2;
      lip.position.set(rx + l * 0.46, h + 0.08, rz);
    }
    scene.add(lip);
    ramps.push({ x: rx, z: rz, width: w, length: l, height: h, dir });
  };

  createRampMesh(cx - 12, cz, 8.5, 13, 3.1, 'north');
  createRampMesh(cx + 12, cz - 8, 8.5, 15, 3.6, 'east');
}

function addTrafficLights(
  scene: THREE.Scene,
  cx: number,
  cz: number,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T
) {
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 }));
  const housingMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
  const greenMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const amberMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));

  const pole = new THREE.Mesh(unitCyl, poleMat);
  pole.scale.set(0.14, 7.2, 0.14);
  pole.position.set(cx + 8.4, 3.6, cz + 8.4);
  scene.add(pole);
  const arm = new THREE.Mesh(unitBox, poleMat);
  arm.scale.set(5.4, 0.2, 0.2);
  arm.position.set(cx + 5.7, 6.8, cz + 8.4);
  scene.add(arm);
  const box = new THREE.Mesh(unitBox, housingMat);
  box.scale.set(0.55, 1.45, 0.4);
  box.position.set(cx + 3.6, 6.8, cz + 8.4);
  scene.add(box);
  const lens = new THREE.Mesh(unitBox, cx === 0 ? greenMat : amberMat);
  lens.scale.set(0.28, 0.28, 0.46);
  lens.position.set(cx + 3.6, 6.45, cz + 8.4);
  scene.add(lens);
}

function createDetailedTrafficCar(
  colorHex: number,
  textures: ProceduralTextures,
  track: <T extends { dispose: () => void }>(item: T) => T,
  isSoftwareGl: boolean
) {
  const group = new THREE.Group();
  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.22,
      metalness: 0.56,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    })
  );
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 }));
  const rimMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 }));
  const headMat = track(new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfff3c4, emissiveIntensity: 1.1 }));
  const brakeMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 0.25 }));

  const sh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.6, 5.1)),
    track(new THREE.MeshBasicMaterial({ map: textures.carShadow, transparent: true, opacity: 0.65, depthWrite: false }))
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  group.add(sh);

  const profile = new THREE.Shape();
  profile.moveTo(-2.15, 0.28);
  profile.lineTo(-2.22, 0.68);
  profile.quadraticCurveTo(-1.8, 0.94, -1.0, 0.96);
  profile.lineTo(-0.5, 1.46);
  profile.lineTo(0.65, 1.46);
  profile.lineTo(1.2, 0.96);
  profile.lineTo(2.15, 0.9);
  profile.lineTo(2.2, 0.28);
  profile.closePath();

  const bGeo = track(
    new THREE.ExtrudeGeometry(profile, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.06,
      bevelSegments: 2,
    })
  );
  bGeo.translate(0, 0, -0.83);
  bGeo.rotateY(-Math.PI / 2);
  bGeo.computeVertexNormals();
  const body = new THREE.Mesh(bGeo, bodyMat);
  body.castShadow = !isSoftwareGl;
  group.add(body);

  const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.66, 0.42, 1.85)), glassMat);
  cabin.position.set(0, 1.22, 0.14);
  group.add(cabin);

  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.11, 0.08)), headMat);
    hl.position.set(s * 0.62, 0.72, -2.23);
    group.add(hl);
    const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.11, 0.08)), brakeMat);
    tl.position.set(s * 0.62, 0.72, 2.21);
    group.add(tl);
  }

  const wGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16)).rotateZ(Math.PI / 2);
  const rGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12)).rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.92, -1.36], [0.92, -1.36], [-0.92, 1.36], [0.92, 1.36]]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.34, wz);
    group.add(w);
    const r = new THREE.Mesh(rGeo, rimMat);
    r.position.set(wx, 0.34, wz);
    group.add(r);
  }

  return { group, brakeMat, headMat };
}

// ------------------------------------------------------------------
// SATELLITE CITIES (Northport, Mirage City, Mesa Vista, Horizon Bay)
// ------------------------------------------------------------------
function buildOuterCity(
  scene: THREE.Scene,
  city: OuterCityDef,
  asphaltMat: THREE.Material,
  sidewalkMat: THREE.Material,
  curbMat: THREE.Material,
  buildingMaterials: THREE.MeshStandardMaterial[],
  euroMat: THREE.MeshStandardMaterial,
  podiumMat: THREE.Material,
  roofCapMat: THREE.Material,
  euroRoofMat: THREE.Material,
  hvacMat: THREE.Material,
  textures: ProceduralTextures,
  unitBox: THREE.BufferGeometry,
  unitCyl: THREE.BufferGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T,
  colliders: ColliderBox[],
  lampPositions: [number, number, number][],
  isSoftwareGl: boolean
) {
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(city.accentHex),
      emissive: new THREE.Color(city.accentHex),
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.4,
    })
  );

  // Pick biome-appropriate skyscraper & mid-rise palette
  const palette =
    city.style === 'alpine'
      ? [buildingMaterials[buildingMaterials.length - 1], buildingMaterials[0], euroMat]
      : city.style === 'desert'
      ? [buildingMaterials[1] ?? buildingMaterials[0], euroMat, buildingMaterials[0]]
      : city.style === 'western'
      ? [euroMat, buildingMaterials[1] ?? buildingMaterials[0], buildingMaterials[buildingMaterials.length - 1]]
      : [buildingMaterials[0], buildingMaterials[buildingMaterials.length - 1], buildingMaterials[1] ?? buildingMaterials[0]];

  if (city.axis === 'island') {
    // Horizon Bay — scenic waterfront resort city encircling Horizon Island plaza
    const ringGeo = track(new THREE.RingGeometry(82, 102, 48)).rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, asphaltMat);
    ring.position.set(city.x, 0.045, city.z);
    ring.receiveShadow = true;
    scene.add(ring);

    const towerCoords: [number, number, number, number, number][] = [
      [-115, -95, 24, 58, 22],
      [-55, -138, 26, 72, 24],
      [18, -148, 22, 44, 20],
      [126, -128, 24, 38, 22],
      [-132, 92, 26, 62, 24],
      [-60, 138, 24, 48, 22],
      [28, 146, 26, 68, 24],
      [108, 118, 24, 42, 22],
      [154, 46, 22, 54, 22],
      [156, -12, 24, 80, 22],
    ];
    towerCoords.forEach(([ox, oz, w, h, d], idx) => {
      const tx = city.x + ox;
      const tz = city.z + oz;
      const pad = new THREE.Mesh(unitBox, sidewalkMat);
      pad.scale.set(w + 10, 0.22, d + 10);
      pad.position.set(tx, 0.04, tz);
      pad.receiveShadow = true;
      scene.add(pad);

      addCompositeTower(
        scene,
        tx,
        tz,
        w,
        h,
        d,
        palette[idx % palette.length],
        podiumMat,
        city.style === 'western' ? euroRoofMat : roofCapMat,
        hvacMat,
        unitBox,
        unitCyl,
        colliders,
        isSoftwareGl
      );

      if (h >= 54) {
        const crown = new THREE.Mesh(unitBox, accentMat);
        crown.scale.set(w * 0.78, 0.55, d * 0.78);
        crown.position.set(tx, h + 1.0, tz);
        scene.add(crown);
      }
    });

    // Ring road streetlamps
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      lampPositions.push([city.x + Math.cos(a) * 105, city.z + Math.sin(a) * 105, -a + Math.PI / 2]);
    }
    return;
  }

  // Highway-aligned Satellite City grid (Northport, Mirage City, Mesa Vista)
  // Every street terminates cleanly at the outer perimeter (±172) with zero dead-end stubs or duplicate center overlaps
  const isNS = city.axis === 'ns';
  const gridSpan = 344 + ROAD_WIDTH; // flush at ±172 outer intersections
  const halfSideLen = 172 - HIGHWAY_WIDTH * 0.5;
  const roadGeoLong = track(
    new THREE.PlaneGeometry(isNS ? ROAD_WIDTH : gridSpan, isNS ? gridSpan : ROAD_WIDTH)
  ).rotateX(-Math.PI / 2);
  const roadGeoCrossHalf = track(
    new THREE.PlaneGeometry(isNS ? halfSideLen : ROAD_WIDTH, isNS ? ROAD_WIDTH : halfSideLen)
  ).rotateX(-Math.PI / 2);

  // Two parallel side avenues per side flanking the main highway
  for (const off of [-88, 88, -172, 172]) {
    const r = new THREE.Mesh(roadGeoLong, asphaltMat);
    r.position.set(city.x + (isNS ? off : 0), 0.04, city.z + (isNS ? 0 : off));
    r.receiveShadow = true;
    scene.add(r);
  }
  // Cross streets split cleanly to each side of the main highway (no overlapping double-road strip!)
  for (const off of [-172, -96, 0, 96, 172]) {
    for (const side of [-1, 1]) {
      const midSide = side * (HIGHWAY_WIDTH * 0.5 + halfSideLen * 0.5);
      const r = new THREE.Mesh(roadGeoCrossHalf, asphaltMat);
      r.position.set(
        city.x + (isNS ? midSide : off),
        0.045,
        city.z + (isNS ? off : midSide)
      );
      r.receiveShadow = true;
      scene.add(r);
    }
  }

  // Central sidewalk plaza aprons flanking the highway (keeps roadway 100% open!)
  const blockSideOffsets = [-130, -49, 49, 130];
  const blockAlongOffsets = [-134, -48, 48, 134];
  let idx = 0;
  for (const side of blockSideOffsets) {
    for (const along of blockAlongOffsets) {
      const bx = city.x + (isNS ? side : along);
      const bz = city.z + (isNS ? along : side);

      // Keep the block closest to the city's permanent fuel station clear
      if (Math.hypot(bx - city.fuelPos.x, bz - city.fuelPos.z) < 42) continue;

      const pad = new THREE.Mesh(unitBox, sidewalkMat);
      pad.scale.set(isNS ? 54 : 62, 0.22, isNS ? 62 : 54);
      pad.position.set(bx, 0.03, bz);
      pad.receiveShadow = true;
      scene.add(pad);

      const curb = new THREE.Mesh(unitBox, curbMat);
      curb.scale.set(isNS ? 54.6 : 62.6, 0.14, isNS ? 62.6 : 54.6);
      curb.position.set(bx, -0.02, bz);
      scene.add(curb);

      const isInner = Math.abs(side) < 90 && Math.abs(along) < 90;
      const w = isInner ? 28 : 24;
      const d = isInner ? 28 : 24;
      const h = isInner ? 46 + ((idx * 17) % 38) : 22 + ((idx * 13) % 28);
      const mat = palette[idx % palette.length];
      idx++;

      addCompositeTower(
        scene,
        bx,
        bz,
        w,
        h,
        d,
        mat,
        podiumMat,
        city.style === 'western' ? euroRoofMat : roofCapMat,
        hvacMat,
        unitBox,
        unitCyl,
        colliders,
        isSoftwareGl
      );

      if (h > 44) {
        const crown = new THREE.Mesh(unitBox, accentMat);
        crown.scale.set(w * 0.78, 0.58, d * 0.78);
        crown.position.set(bx, h + 1.0, bz);
        scene.add(crown);
      }
    }
  }

  // Permanent City Gas Station (tucked cleanly beside main boulevard)
  buildGasStation(
    scene,
    city.fuelPos.x,
    city.fuelPos.z,
    city.fuelPos.label,
    textures,
    unitBox,
    track,
    colliders,
    isSoftwareGl
  );

  // Welcome Highway Gantries at both entrances to the city
  const gantryRot = isNS ? 0 : Math.PI / 2;
  for (const dir of [-208, 208]) {
    const gx = city.x + (isNS ? 0 : dir);
    const gz = city.z + (isNS ? dir : 0);
    buildHighwayGantry(
      scene,
      gx,
      gz,
      'WELCOME TO',
      city.name.toUpperCase(),
      'CITY CENTER',
      textures,
      unitBox,
      track,
      colliders,
      gantryRot
    );
  }

  // Streetlamps lining main highway through the city (zero extra draw calls!)
  for (let along = -180; along <= 180; along += 60) {
    if (Math.abs(along) < 28) continue;
    if (isNS) {
      lampPositions.push([city.x + HIGHWAY_WIDTH * 0.5 + 1.8, city.z + along, 0]);
      lampPositions.push([city.x - HIGHWAY_WIDTH * 0.5 - 1.8, city.z + along, Math.PI]);
    } else {
      lampPositions.push([city.x + along, city.z + HIGHWAY_WIDTH * 0.5 + 1.8, Math.PI / 2]);
      lampPositions.push([city.x + along, city.z - HIGHWAY_WIDTH * 0.5 - 1.8, -Math.PI / 2]);
    }
  }
}

