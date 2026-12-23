import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { simAudio } from './audio';
import { buildCarRig, CarRig } from './carBuilder';
import {
  DEALERSHIPS,
  DESERT_JUMP_POS,
  FERRIS_PARK_POS,
  GAS_STATIONS,
  getBiomeAt,
  getCarSpec,
  isNearHighwayFuel,
  isOnHorizonIsland,
  isOnOceanCauseway,
  isOnRoad,
  LIGHTHOUSE_POS,
  OUTER_CITIES,
  outerGroundHeightAt,
  PLAZA_POS,
  RAMP_PARK_POS,
  ROUNDABOUT_POS,
  TELEPORT_SPOTS,
  WORLD_HALF_SIZE,
} from './config';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  CameraMode,
  CarId,
  CarTuning,
  ChatMessage,
  ConnectionStatus,
  DriveMode,
  GraphicsQuality,
  HudSnapshot,
  MiniMapEntity,
  MissionState,
  MissionType,
  NearbyShowroomCar,
  RemotePlayerState,
  SaveData,
  SignalMode,
  TeleportPlace,
  TimeOfDay,
} from './types';
import { getDefaultTuning } from './config';
import { MultiplayerClient } from './multiplayer';
import { buildOpenWorld, BuiltWorld } from './worldBuilder';

const _vecForward = new THREE.Vector3();
const _vecRight = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

const CHECKPOINT_ROUTE: [number, number][] = [
  [0, -90],
  [0, -340],
  [180, 0],
  [0, 90],
];

interface SmokePuff {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface RemoteCarEntry {
  rig: CarRig;
  label: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  carId: CarId;
  paintHex: string;
  name: string;
  curX: number;
  curY: number;
  curZ: number;
  curHeading: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetHeading: number;
  state: RemotePlayerState;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSaveChange: (patch: Partial<SaveData>) => void;
}

export class ApexSimEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private airMotes: THREE.Points | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private world: BuiltWorld;
  private carRig: CarRig;

  private frameId = 0;
  private disposed = false;
  private lastPerf = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private blinkTimer = 0;
  private bannerTimer = 0;
  private crashCooldown = 0;
  private shakeMag = 0;
  private statusBanner: string | null = null;

  // Save-backed state
  private started = false;
  private cash: number;
  private odometerKm: number;
  private ownedCars: CarId[];
  private activeCarId: CarId;
  private tuningByCar: Record<CarId, CarTuning>;
  private timeOfDay: TimeOfDay;
  private driveMode: DriveMode;
  private graphicsQuality: GraphicsQuality;
  private muted: boolean;
  private playerName: string;

  // Real-time WebSocket multiplayer state
  private mp: MultiplayerClient;
  private mpStatus: ConnectionStatus = 'connecting';
  private mpRoom = 'global';
  private mpSelfId: string | null = null;
  private remotePlayers: RemotePlayerState[] = [];
  private remoteRigs = new Map<string, RemoteCarEntry>();
  private chatMessages: ChatMessage[] = [];

  // Car driving physics state (spawns facing Metro Motors & downtown boulevard)
  private x = -12;
  private y = 0;
  private z = 14;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private heading = 0.24;
  private smoothSteer = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private yawRate = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private rollVel = 0;
  private pitchVel = 0;
  private heave = 0;
  private heaveVel = 0;
  private slopePitch = 0;
  private slopeRoll = 0;
  private grounded = true;
  private wasGrounded = true;
  private lastAirVy = 0;
  private prevVForward = 0;
  private prevVLateral = 0;
  private accelLongSmooth = 0;
  private accelLatSmooth = 0;
  private offroadAmount = 0;
  private fuel = 100;
  private nitro = 100;
  private nitroActive = false;
  private engineOn = true;
  private headlightsOn = false;
  private signalMode: SignalMode = 'off';
  private doorsOpen = false;
  private hoodOpen = false;
  private trunkOpen = false;
  private driftScore = 0;
  private driftActive = false;
  private gear = 'N';
  private gearIdx = 1;
  private lastGearIdx = 1;
  private shiftTimer = 0;
  private backfireTimer = 0;
  private brakeHeat = 0;
  private rpm = 0.14;

  // On-foot Third-Person Walk Around mode (GTA / Car Simulator 2 style!)
  private onFoot = false;
  private footX = -14.2;
  private footZ = 14;
  private footYaw = 0.35;
  private footPitch = -0.18;
  private walkAnimPhase = 0;
  private driverGroup: THREE.Group;
  private driverLimbs: { leftArm: THREE.Mesh; rightArm: THREE.Mesh; leftLeg: THREE.Mesh; rightLeg: THREE.Mesh } | null = null;
  private driverDisposables: { dispose: () => void }[] = [];

  // GTA-style Third-Person Camera (drag to look around, smoothly auto-centers while driving!)
  private cameraMode: CameraMode = 'chase';
  private orbitYaw = 0.58;
  private orbitPitch = 0.24;
  private orbitDist = 7.4;
  private chaseLookYaw = 0;
  private chaseLookPitch = 0;
  private chaseDist = 7.2;
  private lastLookDragAt = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private camPos = new THREE.Vector3(-4, 4.0, 24);
  private camLook = new THREE.Vector3(-12, 1.0, 12);

  // Inputs
  private keys = new Set<string>();
  private touchThrottle = 0;
  private touchSteer = 0;
  private touchHandbrake = false;
  private touchNitro = false;

  // Smoke, dust, impact sparks & tire skid mark pools
  private smokePool: SmokePuff[] = [];
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private sandDustMat: THREE.MeshBasicMaterial;
  private snowDustMat: THREE.MeshBasicMaterial;
  private dirtDustMat: THREE.MeshBasicMaterial;
  private smokeSpawnTimer = 0;

  private sparkPool: SparkParticle[] = [];
  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.MeshBasicMaterial;

  private skidMeshes: THREE.Mesh[] = [];
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private skidIndex = 0;
  private skidTimer = 0;

  // Sun offset vector per time of day so shadows track the player everywhere
  private sunOffset = new THREE.Vector3(130, 165, 100);

  // Optional mission state (OFF by default — zero auto-missions!)
  private mission: MissionState = this.createIdleMission();

  constructor(container: HTMLElement, initial: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.cash = initial.cash;
    this.odometerKm = initial.odometerKm;
    this.ownedCars = [...initial.ownedCars];
    this.activeCarId = initial.activeCarId;
    this.tuningByCar = {
      coupe: { ...initial.tuningByCar.coupe },
      urban: { ...initial.tuningByCar.urban },
      sedan: { ...initial.tuningByCar.sedan },
      kuro: { ...initial.tuningByCar.kuro },
      suv: { ...initial.tuningByCar.suv },
      pickup: { ...initial.tuningByCar.pickup },
      gt: { ...initial.tuningByCar.gt },
      spyder: { ...initial.tuningByCar.spyder },
    };
    this.timeOfDay = initial.timeOfDay;
    this.driveMode = initial.driveMode;
    this.graphicsQuality = initial.graphicsQuality ?? 'realistic';
    this.muted = initial.muted;
    this.playerName = initial.playerName || `Driver ${Math.floor(100 + Math.random() * 900)}`;
    simAudio.setMuted(this.muted);

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(320, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Sky-matched procedural outdoor IBL reflections (clearcoat paint, chrome & glass reflect the real sky!)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.updateEnvironmentReflection(this.timeOfDay);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 4500);
    this.camera.position.copy(this.camPos);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildOpenWorld(this.scene, this.textures, this.isSoftwareGl);
    this.syncSunOffset();
    this.world.applyTimeOfDay(this.timeOfDay);
    this.headlightsOn = this.timeOfDay !== 'day';

    // Subtle atmospheric sunlight motes / rushing air field centered around player
    const moteCount = 160;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 90;
      motePos[i * 3 + 1] = 0.8 + Math.random() * 14;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.14,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.airMotes = new THREE.Points(moteGeo, moteMat);
    this.airMotes.frustumCulled = false;
    this.scene.add(this.airMotes);

    // GPU-only next-gen post-processing pipeline: Bloom -> ACES Output -> Cinematic Grade & Speed Chromatic Split
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w * 0.5, h * 0.5),
        0.09,
        0.32,
        1.14
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());

      const CinematicShader = {
        uniforms: {
          tDiffuse: { value: null },
          uSpeedFx: { value: 0.0 },
          uSaturation: { value: 1.12 },
          uContrast: { value: 1.06 },
          uVignette: { value: 0.28 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse;
          uniform float uSpeedFx;
          uniform float uSaturation;
          uniform float uContrast;
          uniform float uVignette;
          varying vec2 vUv;
          void main() {
            vec2 dir = vUv - 0.5;
            float dist = length(dir);
            // Subtle high-speed & NOS radial chromatic fringe at screen edges
            float ca = uSpeedFx * dist * dist * 0.0085;
            vec3 col;
            col.r = texture2D(tDiffuse, vUv - dir * ca).r;
            col.g = texture2D(tDiffuse, vUv).g;
            col.b = texture2D(tDiffuse, vUv + dir * ca).b;

            // Gentle filmic S-curve micro-contrast & vibrant saturation
            col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
            float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = clamp(mix(vec3(luma), col, uSaturation), 0.0, 1.0);

            // Soft cinema edge vignette (keeps center bright and vivid, deepens corners subtly)
            float vig = 1.0 - smoothstep(0.42, 0.92, dist) * uVignette;
            gl_FragColor = vec4(col * vig, 1.0);
          }
        `,
      };
      const cinematicPass = new ShaderPass(CinematicShader);
      composer.addPass(cinematicPass);

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.cinematicPass = cinematicPass;
    }

    this.applyGraphicsSettings();

    this.carRig = buildCarRig(
      this.activeCarId,
      this.tuningByCar[this.activeCarId],
      this.textures,
      this.isSoftwareGl
    );
    this.carRig.root.position.set(this.x, this.y, this.z);
    this.carRig.root.rotation.y = this.heading;
    this.scene.add(this.carRig.root);

    // Stylized 3D Driver Character for third-person Walk Around mode
    this.driverGroup = this.buildDriverCharacter();
    this.driverGroup.visible = false;
    this.scene.add(this.driverGroup);

    // Tire smoke & surface-matched dust pool
    this.smokeGeo = new THREE.SphereGeometry(0.32, 7, 6);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.sandDustMat = new THREE.MeshBasicMaterial({
      color: 0xd9b382,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.snowDustMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.dirtDustMat = new THREE.MeshBasicMaterial({
      color: 0xb09878,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.smokeGeo, this.smokeMat);
      m.visible = false;
      this.scene.add(m);
      this.smokePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.78 });
    }

    // Additive impact sparks pool for wall & car collisions
    this.sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.42);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 20; i++) {
      const sp = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      sp.visible = false;
      this.scene.add(sp);
      this.sparkPool.push({ mesh: sp, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.34 });
    }

    // Persistent tire skid mark pool
    this.skidGeo = new THREE.PlaneGeometry(0.34, 1.15);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      map: this.textures.skidMark,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    for (let i = 0; i < 160; i++) {
      const sk = new THREE.Mesh(this.skidGeo, this.skidMat);
      sk.visible = false;
      this.scene.add(sk);
      this.skidMeshes.push(sk);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Real-time WebSocket multiplayer (auto-connects & reconnects to /ws)
    this.mp = new MultiplayerClient({
      onStatusChange: (status, selfId, room) => {
        this.mpStatus = status;
        this.mpSelfId = selfId;
        this.mpRoom = room;
        this.emitHud();
      },
      onPlayersChange: (players) => {
        this.remotePlayers = players;
        this.syncRemoteRigs(players);
        this.emitHud();
      },
      onChatMessage: (msg) => {
        this.chatMessages = [...this.chatMessages.slice(-24), msg];
        if (msg.id !== this.mpSelfId) {
          this.showBanner(`${msg.name}: ${msg.text}`);
        }
        this.emitHud();
      },
      onRemoteHorn: (playerId) => {
        const entry = this.remoteRigs.get(playerId);
        if (entry && Math.hypot(entry.curX - this.x, entry.curZ - this.z) < 95) {
          simAudio.playHorn();
        }
      },
    });
    this.mp.connect(this.mpRoom, this.buildLocalSyncPayload(false));

    this.bindEvents();
    this.lastPerf = performance.now();
    this.emitHud();
    this.tick();
  }

  private applyGraphicsSettings() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    if (this.graphicsQuality === 'realistic') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.world.sunLight.castShadow = true;
      if (this.bloomPass) {
        this.bloomPass.enabled = true;
        this.bloomPass.strength = this.timeOfDay === 'night' ? 0.34 : 0.08;
        this.bloomPass.threshold = this.timeOfDay === 'night' ? 0.88 : 1.18;
      }
    } else if (this.graphicsQuality === 'balanced') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.world.sunLight.castShadow = true;
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.world.sunLight.castShadow = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
    }
  }

  private syncSunOffset() {
    if (this.timeOfDay === 'day') this.sunOffset.set(130, 165, 100);
    else if (this.timeOfDay === 'sunset') this.sunOffset.set(-160, 52, -90);
    else this.sunOffset.set(80, 140, -80);
  }

  private updateEnvironmentReflection(tod: TimeOfDay) {
    const envScene = new THREE.Scene();
    const skyColors =
      tod === 'day'
        ? { top: 0x1652a8, horizon: 0x8ac4f7, ground: 0x3b4436, sun: 0xfff3d0, sunDir: new THREE.Vector3(0.56, 0.52, 0.42).normalize() }
        : tod === 'sunset'
        ? { top: 0x1e2c61, horizon: 0xf0934f, ground: 0x2e2124, sun: 0xffbe6b, sunDir: new THREE.Vector3(-0.78, 0.22, -0.42).normalize() }
        : { top: 0x050b1c, horizon: 0x192c4d, ground: 0x0b0f17, sun: 0xb8d4ff, sunDir: new THREE.Vector3(0.35, 0.58, -0.6).normalize() };

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(skyColors.top) },
        uHorizon: { value: new THREE.Color(skyColors.horizon) },
        uGround: { value: new THREE.Color(skyColors.ground) },
        uSun: { value: new THREE.Color(skyColors.sun) },
        uSunDir: { value: skyColors.sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = d.y >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(d.y, 0.0, 1.0), 0.65))
            : mix(uHorizon * 0.42, uGround, smoothstep(0.0, -0.35, d.y));
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSun * (pow(s, 18.0) * 0.55 + pow(s, 220.0) * 4.5);
          // Horizon crisp highlight strip simulating city/coastal bounce on car doors
          col += uHorizon * exp(-abs(d.y - 0.03) * 18.0) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const oldRT = this.envRT;
    this.envRT = this.pmremGenerator.fromScene(envScene, 0.025);
    this.scene.environment = this.envRT.texture;
    if (oldRT) oldRT.dispose();
    domeGeo.dispose();
    domeMat.dispose();
  }

  private createIdleMission(): MissionState {
    return {
      type: 'none',
      label: 'Free Roam',
      instruction: '',
      targetX: 0,
      targetZ: 0,
      radius: 4,
      progress: 0,
      goal: 1,
      reward: 0,
      holdTimer: 0,
      status: 'idle',
      completedTimer: 0,
    };
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    simAudio.update(0, 0, 0, false, 0, false);
    this.mp.destroy();
    this.clearRemoteRigs();
    this.driverDisposables.forEach((d) => d.dispose());
    if (this.airMotes) {
      this.airMotes.geometry.dispose();
      (this.airMotes.material as THREE.Material).dispose();
    }
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.sandDustMat.dispose();
    this.snowDustMat.dispose();
    this.dirtDustMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.carRig.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.envRT?.dispose();
    this.pmremGenerator.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  private handleContextLost = (e: Event) => e.preventDefault();

  private handleResize = () => {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(320, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w * 0.5, h * 0.5);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName ?? '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(e.code);

    if (!this.started) return;
    simAudio.unlock();

    if (e.code === 'KeyF') {
      if (this.isNearGasStation() && this.fuel < 96 && !this.onFoot) this.refuel();
      else this.toggleWalkMode();
    } else if (e.code === 'KeyC') this.cycleCamera();
    else if (e.code === 'KeyL') this.toggleHeadlights();
    else if (e.code === 'KeyH') this.honk();
    else if (e.code === 'KeyQ') this.toggleSignal('left');
    else if (e.code === 'KeyE') {
      // Allow E to inspect a nearby showroom car without toggling turn signal
      if (!this.findNearbyShowroomCar()) this.toggleSignal('right');
    } else if (e.code === 'KeyJ') this.toggleSignal('hazard');
    else if (e.code === 'KeyT') this.cycleTimeOfDay();
    else if (e.code === 'KeyI') this.toggleEngine();
    else if (e.code === 'KeyR') this.respawn();
    else if (e.code === 'Digit1') this.toggleDoors();
    else if (e.code === 'Digit2') this.toggleHood();
    else if (e.code === 'Digit3') this.toggleTrunk();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.started) return;
    if (this.cameraMode !== 'hood' || this.onFoot) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.draggingLook) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.lastLookDragAt = this.elapsed;
    if (this.onFoot) {
      this.footYaw -= dx * 0.006;
      this.footPitch = THREE.MathUtils.clamp(this.footPitch - dy * 0.004, -0.52, 0.36);
    } else if (this.cameraMode === 'chase' || this.cameraMode === 'sport') {
      this.chaseLookYaw -= dx * 0.0065;
      this.chaseLookPitch = THREE.MathUtils.clamp(this.chaseLookPitch + dy * 0.004, -0.18, 0.55);
    } else {
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.005, 0.1, 1.05);
    }
  };

  private handlePointerUp = () => {
    this.draggingLook = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.onFoot) return;
    if (this.cameraMode === 'orbit') {
      this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.006, 4.4, 15);
    } else if (this.cameraMode === 'chase' || this.cameraMode === 'sport') {
      this.chaseDist = THREE.MathUtils.clamp(this.chaseDist + e.deltaY * 0.005, 4.8, 12.5);
    }
  };

  // Public API
  enterWorld() {
    this.started = true;
    simAudio.unlock();
    this.cameraMode = 'chase';
    this.showBanner('Free Roam — Explore 6 biomes & 4 dealerships · Press F to walk');
    this.emitHud();
  }

  setTouchInput(throttle: number, steer: number, handbrake: boolean, nitro = false) {
    if (throttle !== 0 || steer !== 0 || handbrake || nitro) simAudio.unlock();
    this.touchThrottle = throttle;
    this.touchSteer = steer;
    this.touchHandbrake = handbrake;
    this.touchNitro = nitro;
  }

  setGraphicsQuality(quality: GraphicsQuality) {
    this.graphicsQuality = quality;
    this.applyGraphicsSettings();
    this.callbacks.onSaveChange({ graphicsQuality: quality });
    this.showBanner(`Graphics: ${quality.charAt(0).toUpperCase() + quality.slice(1)}`);
    this.emitHud();
  }

  toggleWalkMode() {
    if (!this.onFoot) {
      if (Math.hypot(this.vx, this.vz) > 5.0) {
        this.showBanner('Slow down to exit car');
        this.emitHud();
        return;
      }
      this.onFoot = true;
      const rightX = Math.cos(this.heading);
      const rightZ = -Math.sin(this.heading);
      this.footX = this.x - rightX * 2.15;
      this.footZ = this.z - rightZ * 2.15;
      this.footYaw = this.heading + 0.35;
      this.footPitch = -0.04;
      this.doorsOpen = true;
      simAudio.playDoorClick();
      this.showBanner('Walk inside any dealership to inspect & buy cars');
    } else if (this.isNearCar()) {
      this.onFoot = false;
      this.doorsOpen = false;
      simAudio.playDoorClick();
      this.showBanner('Back in driver seat');
    } else {
      this.showBanner('Walk closer to your car to enter');
    }
    this.emitHud();
  }

  toggleDoors() {
    this.doorsOpen = !this.doorsOpen;
    simAudio.playDoorClick();
    this.emitHud();
  }

  toggleHood() {
    this.hoodOpen = !this.hoodOpen;
    simAudio.playDoorClick();
    this.emitHud();
  }

  toggleTrunk() {
    this.trunkOpen = !this.trunkOpen;
    simAudio.playDoorClick();
    this.emitHud();
  }

  toggleSignal(mode: 'left' | 'right' | 'hazard') {
    this.signalMode = this.signalMode === mode ? 'off' : mode;
    this.emitHud();
  }

  cycleCamera() {
    const order: CameraMode[] = ['chase', 'sport', 'hood', 'orbit'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.showBanner(`Camera: ${this.cameraMode.toUpperCase()}`);
    this.emitHud();
  }

  setDriveMode(mode: DriveMode) {
    this.driveMode = mode;
    this.callbacks.onSaveChange({ driveMode: mode });
    this.showBanner(`${mode.toUpperCase()} mode`);
    this.emitHud();
  }

  cycleTimeOfDay() {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.timeOfDay = next;
    this.syncSunOffset();
    this.world.applyTimeOfDay(next);
    this.updateEnvironmentReflection(next);
    this.applyGraphicsSettings();
    if (next === 'night') this.headlightsOn = true;
    this.callbacks.onSaveChange({ timeOfDay: next });
    this.showBanner(`Time: ${next.charAt(0).toUpperCase() + next.slice(1)}`);
    this.emitHud();
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.emitHud();
  }

  toggleEngine() {
    this.engineOn = !this.engineOn;
    simAudio.unlock();
    simAudio.playEngineToggle(this.engineOn);
    this.showBanner(this.engineOn ? 'Engine started' : 'Engine off');
    this.emitHud();
  }

  toggleMute() {
    this.muted = !this.muted;
    simAudio.setMuted(this.muted);
    this.callbacks.onSaveChange({ muted: this.muted });
    this.emitHud();
  }

  honk() {
    simAudio.unlock();
    simAudio.playHorn();
    this.mp.sendHorn();
  }

  setPlayerName(name: string) {
    const cleaned = name.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 16);
    if (!cleaned) return;
    this.playerName = cleaned;
    this.callbacks.onSaveChange({ playerName: cleaned });
    this.mp.sendState(this.buildLocalSyncPayload(false));
    this.emitHud();
  }

  joinRoom(room: string) {
    const cleaned = room.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 16) || 'global';
    this.mpRoom = cleaned;
    this.chatMessages = [];
    this.clearRemoteRigs();
    this.remotePlayers = [];
    this.mp.connect(cleaned, this.buildLocalSyncPayload(false));
    this.showBanner(`Joining room: ${cleaned}`);
    this.emitHud();
  }

  sendChat(text: string) {
    const cleaned = text.trim().slice(0, 80);
    if (!cleaned) return;
    this.mp.sendChat(cleaned);
  }

  teleportToPlayer(playerId: string) {
    const target = this.remoteRigs.get(playerId);
    if (!target) return;
    this.onFoot = false;
    this.x = target.curX + 6;
    this.z = target.curZ + 4;
    this.y = Math.max(0, target.curY);
    this.heading = target.curHeading;
    this.resetMotionState();
    this.showBanner(`Teleported to ${target.name}`);
    this.emitHud();
  }

  respawn() {
    this.onFoot = false;
    this.x = -12;
    this.y = 0;
    this.z = 14;
    this.heading = 0.24;
    this.steerAngle = 0;
    this.resetMotionState();
    this.showBanner('Back at Metro Motors');
    this.emitHud();
  }

  teleportTo(place: TeleportPlace) {
    const spot = TELEPORT_SPOTS[place];
    this.onFoot = false;
    this.x = spot.x;
    this.z = spot.z;
    this.heading = spot.heading;
    this.y = this.sampleSurfaceHeight(this.x, this.z);
    this.resetMotionState();
    this.showBanner(`Arrived at ${spot.label}`);
    this.emitHud();
  }

  private resetMotionState() {
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.rollVel = 0;
    this.pitchVel = 0;
    this.heave = 0;
    this.heaveVel = 0;
    this.prevVForward = 0;
    this.prevVLateral = 0;
    this.accelLongSmooth = 0;
    this.accelLatSmooth = 0;
    this.shiftTimer = 0;
    this.backfireTimer = 0;
    this.brakeHeat = 0;
    this.gearIdx = 1;
    this.lastGearIdx = 1;
    this.grounded = true;
    this.wasGrounded = true;
    this.lastAirVy = 0;
  }

  refuel() {
    if (this.fuel >= 99) return;
    const cost = Math.round((100 - this.fuel) * 0.4);
    if (this.cash >= cost) {
      this.cash -= cost;
      this.fuel = 100;
      simAudio.playCash();
      this.callbacks.onSaveChange({ cash: this.cash });
      this.showBanner(`Tank full (-$${cost})`);
    } else {
      this.fuel = 100;
      this.showBanner('Complimentary top-up');
    }
    this.emitHud();
  }

  selectOrBuyCar(carId: CarId, spawnOutside = false) {
    const spec = getCarSpec(carId);
    if (!this.ownedCars.includes(carId)) {
      if (this.cash < spec.price) {
        this.showBanner(`Need $${(spec.price - this.cash).toLocaleString()} more`);
        this.emitHud();
        return;
      }
      this.cash -= spec.price;
      this.ownedCars.push(carId);
      simAudio.playCash();
      this.showBanner(`Purchased ${spec.name}!`);
    }
    this.activeCarId = carId;
    this.swapCarMesh();
    if (spawnOutside) {
      const dealer = DEALERSHIPS.find((d) => d.id === spec.dealershipId);
      if (dealer) {
        this.x = dealer.teleportPos.x;
        this.z = dealer.teleportPos.z;
        this.heading = dealer.teleportPos.heading;
        this.y = 0;
        this.vx = 0;
        this.vz = 0;
        this.onFoot = false;
        this.doorsOpen = false;
      }
    }
    this.callbacks.onSaveChange({
      cash: this.cash,
      ownedCars: [...this.ownedCars],
      activeCarId: carId,
    });
    this.emitHud();
  }

  updateTuning(patch: Partial<CarTuning>) {
    const current = this.tuningByCar[this.activeCarId];
    const next: CarTuning = { ...current, ...patch };
    this.tuningByCar[this.activeCarId] = next;
    this.carRig.applyTuning(next);
    this.callbacks.onSaveChange({
      tuningByCar: {
        coupe: { ...this.tuningByCar.coupe },
        urban: { ...this.tuningByCar.urban },
        sedan: { ...this.tuningByCar.sedan },
        kuro: { ...this.tuningByCar.kuro },
        suv: { ...this.tuningByCar.suv },
        pickup: { ...this.tuningByCar.pickup },
        gt: { ...this.tuningByCar.gt },
        spyder: { ...this.tuningByCar.spyder },
      },
    });
    this.emitHud();
  }

  startMission(type: MissionType) {
    if (type === 'none') {
      this.cancelMission();
      return;
    }
    if (type === 'parking') {
      this.mission = {
        type: 'parking',
        label: 'Parking Bay',
        instruction: 'Park slowly inside the green bay at Parking Plaza',
        targetX: PLAZA_POS.x + 12,
        targetZ: PLAZA_POS.z - 16,
        radius: 5.2,
        progress: 0,
        goal: 1,
        reward: 350,
        holdTimer: 0,
        status: 'active',
        completedTimer: 0,
      };
      this.world.setMissionMarker(true, this.mission.targetX, this.mission.targetZ, this.mission.radius, 0x10b981);
    } else if (type === 'speedtrap') {
      this.mission = {
        type: 'speedtrap',
        label: 'Speed Trap',
        instruction: 'Blast past the Euro Highway gate over 110 km/h',
        targetX: 0,
        targetZ: -210,
        radius: 10.5,
        progress: 0,
        goal: 1,
        reward: 320,
        holdTimer: 0,
        status: 'active',
        completedTimer: 0,
      };
      this.world.setMissionMarker(true, this.mission.targetX, this.mission.targetZ, this.mission.radius, 0xf59e0b);
    } else if (type === 'checkpoints') {
      const [cx, cz] = CHECKPOINT_ROUTE[0];
      this.mission = {
        type: 'checkpoints',
        label: 'City Loop',
        instruction: 'Cruise through 4 highway checkpoints at your own pace',
        targetX: cx,
        targetZ: cz,
        radius: 9.5,
        progress: 0,
        goal: CHECKPOINT_ROUTE.length,
        reward: 550,
        holdTimer: 0,
        status: 'active',
        completedTimer: 0,
      };
      this.world.setMissionMarker(true, cx, cz, this.mission.radius, 0x06b6d4);
    } else if (type === 'driftzone') {
      this.mission = {
        type: 'driftzone',
        label: 'Drift Target',
        instruction: 'Score 1,200 drift points anywhere in the world',
        targetX: PLAZA_POS.x,
        targetZ: PLAZA_POS.z,
        radius: 14,
        progress: 0,
        goal: 1200,
        reward: 450,
        holdTimer: 0,
        status: 'active',
        completedTimer: 0,
      };
      this.world.setMissionMarker(true, PLAZA_POS.x, PLAZA_POS.z, 12, 0xe11d84);
    }
    this.showBanner(`Optional job started: ${this.mission.label}`);
    this.emitHud();
  }

  cancelMission() {
    this.mission = this.createIdleMission();
    this.world.setMissionMarker(false, 0, 0, 4);
    this.showBanner('Back to pure Free Roam');
    this.emitHud();
  }

  private isNearCar(): boolean {
    return Math.hypot(this.footX - this.x, this.footZ - this.z) < 5.4;
  }

  private isNearGasStation(): boolean {
    const px = this.onFoot ? this.footX : this.x;
    const pz = this.onFoot ? this.footZ : this.z;
    if (GAS_STATIONS.some((gs) => Math.hypot(px - gs.x, pz - gs.z) < 22)) return true;
    return isNearHighwayFuel(px, pz);
  }

  private findNearbyShowroomCar(): NearbyShowroomCar | null {
    const px = this.onFoot ? this.footX : this.x;
    const pz = this.onFoot ? this.footZ : this.z;
    let best: NearbyShowroomCar | null = null;
    let bestDist = 7.8;
    for (const sc of this.world.showroomCars) {
      const d = Math.hypot(px - sc.worldX, pz - sc.worldZ);
      if (d < bestDist) {
        bestDist = d;
        best = {
          carId: sc.carId,
          dealershipId: sc.dealershipId,
          dealershipName: sc.dealershipName,
        };
      }
    }
    return best;
  }

  private findNearDealerName(): string | null {
    const px = this.onFoot ? this.footX : this.x;
    const pz = this.onFoot ? this.footZ : this.z;
    for (const d of DEALERSHIPS) {
      if (Math.hypot(px - d.x, pz - d.z) < 34) return d.name;
    }
    return null;
  }

  private swapCarMesh() {
    this.scene.remove(this.carRig.root);
    this.carRig.dispose();
    this.carRig = buildCarRig(
      this.activeCarId,
      this.tuningByCar[this.activeCarId],
      this.textures,
      this.isSoftwareGl
    );
    this.carRig.root.position.set(this.x, this.y, this.z);
    this.carRig.root.rotation.y = this.heading;
    this.scene.add(this.carRig.root);
  }

  private showBanner(msg: string) {
    this.statusBanner = msg;
    this.bannerTimer = 2.8;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastPerf) / 1000));
    this.lastPerf = now;

    this.stepSimulation(dt);
    if (!this.isSoftwareGl && this.composer && this.graphicsQuality === 'realistic') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private stepSimulation(dt: number) {
    this.elapsed += dt;
    this.blinkTimer += dt;
    if (this.crashCooldown > 0) this.crashCooldown -= dt;
    this.shakeMag = Math.max(0, this.shakeMag - dt * 2.2);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.statusBanner = null;
    }

    const spec = getCarSpec(this.activeCarId);
    const tuning = this.tuningByCar[this.activeCarId];
    const blinkOn = Math.floor(this.blinkTimer * 2.2) % 2 === 0;

    // Update animated doors/hood/trunk anytime
    this.carRig.setOpenables(this.doorsOpen, this.hoodOpen, this.trunkOpen, dt);

    // Smoothly interpolate all live multiplayer cars in this room
    this.updateRemoteRigs(dt, blinkOn);

    // Keep shadow frustum locked onto the player across the entire 90km map!
    const focusX = this.onFoot ? this.footX : this.x;
    const focusZ = this.onFoot ? this.footZ : this.z;
    this.world.sunLight.position.set(
      focusX + this.sunOffset.x,
      this.sunOffset.y,
      focusZ + this.sunOffset.z
    );
    this.world.sunLight.target.position.set(focusX, 0, focusZ);

    // Move atmospheric dust/air motes smoothly with the player & drive dynamic speed FX shader
    if (this.airMotes) {
      this.airMotes.position.set(focusX, 0, focusZ);
    }
    if (this.cinematicPass) {
      const speedKmh = Math.hypot(this.vx, this.vz) * 3.6;
      const targetSpeedFx = this.onFoot
        ? 0
        : Math.min(1, Math.max(0, (speedKmh - 140) / 170) + (this.nitroActive ? 0.55 : 0));
      const cur = this.cinematicPass.uniforms.uSpeedFx.value as number;
      this.cinematicPass.uniforms.uSpeedFx.value = THREE.MathUtils.damp(cur, targetSpeedFx, 6, dt);
    }

    // Title showroom orbit showcasing your car outside Metro Motors & skyline
    if (!this.started) {
      this.orbitYaw += dt * 0.2;
      this.world.updateTraffic(dt, this.x, this.z, this.timeOfDay === 'night');
      this.world.updateAnimated(this.elapsed, dt, this.x, this.z);
      this.carRig.setLights(this.headlightsOn, false, false, false, this.timeOfDay === 'night', blinkOn);
      const dist = 7.2;
      const cx = this.x + Math.sin(this.orbitYaw) * dist;
      const cz = this.z + Math.cos(this.orbitYaw) * dist;
      this.camera.position.set(cx, 2.35, cz);
      this.camera.lookAt(this.x, 0.92, this.z);
      return;
    }

    // WALK AROUND ON FOOT MODE (enter Car Simulator 2 dealerships & inspect!)
    if (this.onFoot) {
      this.world.updateTraffic(dt, this.footX, this.footZ, this.timeOfDay === 'night');
      this.world.updateAnimated(this.elapsed, dt, this.footX, this.footZ);
      this.nitroActive = false;
      this.carRig.setNitroVisual(false, this.elapsed);

      const moveFwd =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
        this.touchThrottle;
      const moveSide =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
        this.touchSteer;

      const fx = -Math.sin(this.footYaw);
      const fz = -Math.cos(this.footYaw);
      const rx = Math.cos(this.footYaw);
      const rz = -Math.sin(this.footYaw);
      const walkSpeed = this.keys.has('ShiftLeft') ? 9.5 : 5.4;

      this.footX += (fx * moveFwd + rx * moveSide) * walkSpeed * dt;
      this.footZ += (fz * moveFwd + rz * moveSide) * walkSpeed * dt;

      // Don't walk off the coastal pier, ocean bridge, or Horizon Island into deep water
      if (this.footX > 43800) {
        const dxI = this.footX - 44600;
        const distI = Math.hypot(dxI, this.footZ);
        if (distI > 405 && !isOnOceanCauseway(this.footX, this.footZ)) {
          this.footX = 44600 + (dxI / distI) * 405;
          this.footZ = (this.footZ / distI) * 405;
        }
      } else if (this.footX > 965) {
        if (Math.abs(this.footZ) > 11.4) this.footZ = Math.sign(this.footZ) * 11.4;
      } else if (this.footX > 765 && !isOnOceanCauseway(this.footX, this.footZ)) {
        this.footX = 765;
      }

      // Solid collision with own car & showroom turntable cars
      const pushOut = (cx: number, cz: number, rad: number) => {
        const dx = this.footX - cx;
        const dz = this.footZ - cz;
        const d = Math.hypot(dx, dz);
        if (d < rad && d > 0.01) {
          this.footX = cx + (dx / d) * rad;
          this.footZ = cz + (dz / d) * rad;
        }
      };
      pushOut(this.x, this.z, 2.15);
      for (const sc of this.world.showroomCars) {
        pushOut(sc.worldX, sc.worldZ, 2.65);
      }

      const fy = this.sampleSurfaceHeight(this.footX, this.footZ);
      const moving = Math.hypot(moveFwd, moveSide) > 0.1;

      // Show & animate our 3D driver character for true GTA third-person walk mode!
      this.driverGroup.visible = true;
      this.driverGroup.position.set(this.footX, fy, this.footZ);
      if (moving) {
        const moveHeading = Math.atan2(-(fx * moveFwd + rx * moveSide), -(fz * moveFwd + rz * moveSide));
        let dH = moveHeading - this.driverGroup.rotation.y;
        while (dH > Math.PI) dH -= Math.PI * 2;
        while (dH < -Math.PI) dH += Math.PI * 2;
        this.driverGroup.rotation.y += dH * Math.min(1, dt * 11);
        this.walkAnimPhase += dt * (this.keys.has('ShiftLeft') ? 13 : 8.5);
      } else {
        this.walkAnimPhase = 0;
      }
      if (this.driverLimbs) {
        const swing = moving ? Math.sin(this.walkAnimPhase) * 0.52 : 0;
        this.driverLimbs.leftLeg.rotation.x = swing;
        this.driverLimbs.rightLeg.rotation.x = -swing;
        this.driverLimbs.leftArm.rotation.x = -swing * 0.75;
        this.driverLimbs.rightArm.rotation.x = swing * 0.75;
      }

      // Over-the-shoulder third-person character camera
      const camDist = 4.1;
      const camHeight = 2.05 - Math.sin(this.footPitch) * 1.4;
      _camDesired.set(
        this.footX - fx * camDist + rx * 0.35,
        fy + Math.max(0.95, camHeight),
        this.footZ - fz * camDist + rz * 0.35
      );
      _camTarget.set(
        this.footX + fx * 3.5,
        fy + 1.42 + Math.sin(this.footPitch) * 2.2,
        this.footZ + fz * 3.5
      );
      this.camPos.lerp(_camDesired, 1 - Math.exp(-10 * dt));
      this.camLook.lerp(_camTarget, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);

      this.carRig.setLights(
        this.headlightsOn,
        false,
        this.signalMode === 'left' || this.signalMode === 'hazard',
        this.signalMode === 'right' || this.signalMode === 'hazard',
        this.timeOfDay === 'night',
        blinkOn
      );
      simAudio.update(0, 0, 0, false, 0, false);

      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.08;
        this.emitHud();
      }
      return;
    }
    this.driverGroup.visible = false;

    // DRIVING MODE
    const throttleKey =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerKey =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

    const throttle = THREE.MathUtils.clamp(throttleKey + this.touchThrottle, -1, 1);
    const steerInput = THREE.MathUtils.clamp(steerKey + this.touchSteer, -1, 1);
    const handbrake = this.keys.has('Space') || this.touchHandbrake;
    const wantNitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchNitro;

    this.nitroActive = wantNitro && throttle > 0 && this.nitro > 2 && this.engineOn && this.fuel > 0;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt * 28);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 9);
    }
    this.carRig.setNitroVisual(this.nitroActive, this.elapsed);

    _vecForward.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    _vecRight.set(Math.cos(this.heading), 0, -Math.sin(this.heading));

    let vForward = this.vx * _vecForward.x + this.vz * _vecForward.z;
    let vLateral = this.vx * _vecRight.x + this.vz * _vecRight.z;

    const stageMult = 1 + tuning.engineStage * 0.14;
    const nitroMult = this.nitroActive ? 1.44 : 1.0;
    const maxFwd = spec.baseSpeed * stageMult * nitroMult;
    const maxRev = 16;
    const accel =
      spec.baseAccel *
      stageMult *
      (this.driveMode === 'awd' ? 1.18 : 1) *
      (this.nitroActive ? 1.55 : 1);

    const canDrive = this.engineOn && this.fuel > 0;
    const braking = (throttle < 0 && vForward > 1.5) || (throttle > 0 && vForward < -1.5) || handbrake;

    // Surface classification (asphalt vs salt flats vs sand vs alpine glacier vs grass/dirt)
    const onAsphalt = isOnRoad(this.x, this.z) || this.isOnPier(this.x, this.z);
    const biomeId = getBiomeAt(this.x, this.z).id;
    const isOffroadVehicle = spec.id === 'suv' || spec.id === 'pickup';
    let surfaceGrip = 1.0;
    let surfaceOffroad = 0;
    let activeDustMat: THREE.MeshBasicMaterial = this.smokeMat;
    if (!onAsphalt) {
      if (biomeId === 'saltflats') {
        surfaceGrip = 0.86;
        surfaceOffroad = 0.16;
        activeDustMat = this.smokeMat;
      } else if (biomeId === 'desert' || biomeId === 'badlands') {
        surfaceGrip = isOffroadVehicle ? 0.82 : 0.58;
        surfaceOffroad = 0.88;
        activeDustMat = this.sandDustMat;
      } else if (biomeId === 'alpine') {
        surfaceGrip = isOffroadVehicle ? 0.72 : this.driveMode === 'awd' ? 0.62 : 0.48;
        surfaceOffroad = 0.72;
        activeDustMat = this.snowDustMat;
      } else {
        surfaceGrip = isOffroadVehicle ? 0.88 : 0.68;
        surfaceOffroad = 0.68;
        activeDustMat = this.dirtDustMat;
      }
    }
    this.offroadAmount = THREE.MathUtils.damp(this.offroadAmount, surfaceOffroad, 6, dt);

    // 6-speed gearbox ratios & shift/backfire timers
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    this.backfireTimer = Math.max(0, this.backfireTimer - dt);

    const gearThresholds = [0, 34, 68, 106, 148, 194, 260];
    const absKmhPre = Math.abs(vForward) * 3.6;
    if (vForward < -0.6) {
      this.gear = 'R';
      this.gearIdx = 0;
      this.lastGearIdx = 0;
      this.rpm = THREE.MathUtils.clamp(0.18 + Math.abs(vForward) / 18, 0.18, 0.96);
    } else if (absKmhPre < 1.5 && Math.abs(throttle) < 0.05) {
      this.gear = 'N';
      this.gearIdx = 1;
      this.rpm = THREE.MathUtils.clamp(0.14 + Math.abs(throttle) * 0.45, 0.14, 0.65);
    } else {
      // Hysteresis prevents rapid hunting between gears
      let g = Math.max(1, Math.min(6, this.gearIdx || 1));
      const upSpeed = gearThresholds[g] * stageMult;
      const downSpeed = g > 1 ? gearThresholds[g - 1] * 0.76 * stageMult : -1;
      if (g < 6 && absKmhPre > upSpeed) g += 1;
      else if (g > 1 && absKmhPre < downSpeed) g -= 1;

      if (g !== this.lastGearIdx && absKmhPre > 16) {
        const upshift = g > this.lastGearIdx;
        if (upshift) {
          this.shiftTimer = 0.09;
          if (throttle > 0.35 && this.engineOn) {
            this.backfireTimer = 0.11;
            simAudio.playShiftPop(true, tuning.engineStage);
          }
        } else if (this.engineOn && throttle < 0.2 && absKmhPre > 48) {
          this.backfireTimer = 0.09;
          simAudio.playShiftPop(false, tuning.engineStage);
        }
        this.lastGearIdx = g;
      }
      this.gearIdx = g;
      this.gear = String(g);
      const gearBot = gearThresholds[g - 1] * stageMult * (g === 1 ? 0 : 0.78);
      const gearTop = gearThresholds[g] * stageMult;
      const rawRpm = 0.24 + ((absKmhPre - gearBot) / Math.max(12, gearTop - gearBot)) * 0.74;
      this.rpm = THREE.MathUtils.clamp(
        this.shiftTimer > 0 ? rawRpm * 0.84 : rawRpm,
        0.18,
        0.99
      );
    }

    // Real bell-shaped torque curve (strong mid-range launch + top-end peak around 68% RPM)
    const torqueCurve = THREE.MathUtils.clamp(
      1.08 - Math.pow((this.rpm - 0.68) * 1.45, 2),
      0.66,
      1.12
    );
    const gearMult =
      this.gearIdx === 1
        ? 1.24
        : this.gearIdx === 2
        ? 1.06
        : this.gearIdx === 3
        ? 0.92
        : this.gearIdx === 4
        ? 0.8
        : this.gearIdx === 5
        ? 0.7
        : 0.62;
    const shiftCut = this.shiftTimer > 0 ? 0.18 : 1.0;
    const effectiveAccel = accel * torqueCurve * gearMult * shiftCut * Math.max(0.76, surfaceGrip);

    if (this.grounded) {
      if (canDrive) {
        if (throttle > 0) {
          vForward += effectiveAccel * throttle * dt;
        } else if (throttle < 0) {
          if (vForward > 0.5) {
            // Strong hydraulic ABS braking scaled slightly by surface grip
            vForward += accel * 1.65 * Math.max(0.62, surfaceGrip) * throttle * dt;
          } else {
            vForward += accel * 0.65 * torqueCurve * throttle * dt;
          }
        }
      }

      if (handbrake) {
        const hbDecel = (24 + surfaceGrip * 4) * dt;
        if (Math.abs(vForward) <= hbDecel) vForward = 0;
        else vForward -= Math.sign(vForward) * hbDecel;
      }

      // Quadratic aerodynamic drag + surface rolling resistance + natural engine braking
      const aeroDrag = 0.00052 * vForward * Math.abs(vForward);
      const rollingRes =
        Math.abs(vForward) > 0.25 ? Math.sign(vForward) * (0.4 + this.offroadAmount * 1.65) : 0;
      const engineBrake = throttle === 0 ? vForward * 0.68 : 0;
      vForward -= (aeroDrag + rollingRes + engineBrake) * dt;
      vForward = THREE.MathUtils.clamp(vForward, -maxRev, maxFwd);

      const absFwd = Math.abs(vForward);

      // Compute real longitudinal/lateral acceleration for dynamic weight transfer
      const rawAccelLong = dt > 0.001 ? (vForward - this.prevVForward) / dt : 0;
      const rawAccelLat = dt > 0.001 ? (vLateral - this.prevVLateral) / dt : 0;
      this.accelLongSmooth = THREE.MathUtils.damp(this.accelLongSmooth, THREE.MathUtils.clamp(rawAccelLong, -28, 28), 10, dt);
      this.accelLatSmooth = THREE.MathUtils.damp(this.accelLatSmooth, THREE.MathUtils.clamp(rawAccelLat, -28, 28), 10, dt);

      // Responsive progressive steering rack — sharp turn-in even at high speed
      this.smoothSteer = THREE.MathUtils.damp(
        this.smoothSteer,
        steerInput,
        steerInput === 0 ? 13 : 9.8,
        dt
      );
      const maxSteerAngle = THREE.MathUtils.lerp(0.66, 0.42, Math.min(1, absFwd / 62));
      const steerTarget = this.smoothSteer * maxSteerAngle;
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerTarget, 16, dt);

      // Bicycle-model Ackermann yaw + real weight transfer + aero downforce
      const wheelBase = Math.max(2.3, spec.wheelBase);
      const kinematicYaw = (vForward / wheelBase) * Math.tan(this.steerAngle);

      const modeGripMult = this.driveMode === 'drift' ? 0.8 : this.driveMode === 'awd' ? 1.16 : 1.0;
      // Braking shifts load forward for crisp nose bite; lift-off helps rotate the rear naturally
      const frontWeightLoad = THREE.MathUtils.clamp(1.0 - this.accelLongSmooth * 0.018, 0.84, 1.32);
      const aeroDownforce = Math.min(2.4, (absFwd * absFwd) / 2400);
      const maxLatAccel =
        spec.baseGrip * 2.6 * surfaceGrip * (1 + aeroDownforce) * modeGripMult * frontWeightLoad;
      const minFastYaw = this.driveMode === 'drift' ? 1.2 : 0.9;
      const maxYawFromGrip = absFwd > 1.5 ? Math.max(minFastYaw, maxLatAccel / absFwd) : 12;

      let targetYaw =
        Math.abs(kinematicYaw) > maxYawFromGrip
          ? Math.sign(kinematicYaw) * maxYawFromGrip * (this.driveMode === 'drift' ? 1.42 : 1.0)
          : kinematicYaw;

      // Controlled lift-off / trail-brake rotation + handbrake whip
      if (handbrake && absFwd > 3.5) {
        targetYaw += this.smoothSteer * 1.45 * (vForward >= 0 ? 1 : -1);
      } else if (braking && absFwd > 12 && Math.abs(this.smoothSteer) > 0.2) {
        targetYaw += this.smoothSteer * 0.28;
      }

      // Subtle tire slip scrub during hard cornering
      const slipRatio =
        absFwd > 6 ? Math.min(1, Math.abs(kinematicYaw) / Math.max(0.1, maxYawFromGrip)) : 0;
      if (slipRatio > 0.8) {
        vForward *= Math.exp(-(slipRatio - 0.75) * 0.4 * dt);
      }

      // Real yaw angular momentum — gives cars tangible weight & smooth counter-steer recovery
      const yawDamp =
        handbrake ? 6.2 : this.driveMode === 'drift' ? 5.6 : this.driveMode === 'awd' ? 11.5 : 9.4;
      this.yawRate = THREE.MathUtils.damp(this.yawRate, targetYaw, yawDamp, dt);
      this.heading += this.yawRate * dt;

      // Surface- and load-aware lateral tire grip
      const baseTireGrip =
        (handbrake
          ? 1.4
          : this.driveMode === 'drift'
          ? 2.1
          : this.driveMode === 'awd'
          ? spec.baseGrip * 1.28
          : spec.baseGrip) * surfaceGrip;
      const effectiveGrip = slipRatio > 1.0 ? baseTireGrip * 0.74 : baseTireGrip;
      vLateral *= Math.exp(-effectiveGrip * dt);
    } else {
      // Airborne: preserve slight angular momentum, zero tire traction
      this.yawRate = THREE.MathUtils.damp(this.yawRate, 0, 1.5, dt);
      this.heading += this.yawRate * dt;
      this.accelLongSmooth = THREE.MathUtils.damp(this.accelLongSmooth, 0, 6, dt);
      this.accelLatSmooth = THREE.MathUtils.damp(this.accelLatSmooth, 0, 6, dt);
    }

    this.prevVForward = vForward;
    this.prevVLateral = vLateral;

    // Brake rotor thermal glow (builds under fast braking, cools in airflow)
    if (braking && Math.abs(vForward) > 6 && this.grounded) {
      this.brakeHeat = Math.min(1, this.brakeHeat + dt * (0.48 + Math.abs(vForward) * 0.012));
    } else {
      const coolRate = 0.14 + Math.min(0.45, Math.abs(vForward) * 0.008);
      this.brakeHeat = Math.max(0, this.brakeHeat - dt * coolRate);
    }
    this.carRig.setBrakeHeat(this.brakeHeat);
    this.carRig.setBackfire(this.backfireTimer > 0);

    _vecForward.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    _vecRight.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    this.vx = _vecForward.x * vForward + _vecRight.x * vLateral;
    this.vz = _vecForward.z * vForward + _vecRight.z * vLateral;

    const prevX = this.x;
    const prevZ = this.z;
    const moveDist = Math.hypot(this.vx * dt, this.vz * dt);
    const subSteps = Math.min(8, Math.max(1, Math.ceil(moveDist / 0.75)));
    const subDt = dt / subSteps;
    const carRadius = 1.12;

    for (let s = 0; s < subSteps; s++) {
      this.x += this.vx * subDt;
      this.z += this.vz * subDt;

      // Coastal ocean shoreline, Trans-Oceanic Mega Bridge guardrails & Horizon Island shore!
      if (this.x > 43800) {
        const dxI = this.x - 44600;
        const dzI = this.z;
        const distI = Math.hypot(dxI, dzI);
        if (distI > 405 && !isOnOceanCauseway(this.x, this.z)) {
          const nx = dxI / distI;
          const nz = dzI / distI;
          this.x = 44600 + nx * 405;
          this.z = nz * 405;
          const dot = this.vx * nx + this.vz * nz;
          if (dot > 0) {
            this.vx -= 1.3 * dot * nx;
            this.vz -= 1.3 * dot * nz;
          }
        }
      } else if (this.x > 965) {
        if (Math.abs(this.z) > 11.3) {
          this.z = Math.sign(this.z) * 11.3;
          if (this.vz * Math.sign(this.z) > 0) this.vz *= -0.22;
        }
      } else if (this.x > 765 && !isOnOceanCauseway(this.x, this.z)) {
        this.x = 765;
        if (this.vx > 0) this.vx *= -0.18;
      }

      // Soft outer 90 km world bounds
      if (this.x > WORLD_HALF_SIZE) {
        this.x = WORLD_HALF_SIZE;
        if (this.vx > 0) this.vx *= -0.35;
      }
      if (this.x < -WORLD_HALF_SIZE) {
        this.x = -WORLD_HALF_SIZE;
        this.vx *= -0.3;
      }
      if (Math.abs(this.z) > WORLD_HALF_SIZE) {
        this.z = Math.sign(this.z) * WORLD_HALF_SIZE;
        this.vz *= -0.3;
      }

      // Solid building, mesa, dealership wall, monument, toll gate & pillar collisions
      for (const box of this.world.colliders) {
        const closestX = THREE.MathUtils.clamp(this.x, box.minX, box.maxX);
        const closestZ = THREE.MathUtils.clamp(this.z, box.minZ, box.maxZ);
        const dx = this.x - closestX;
        const dz = this.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < carRadius * carRadius) {
          let nx = 0;
          let nz = 0;
          let overlap = 0;
          if (distSq < 1e-6) {
            // Push smoothly out through nearest face if car center ever enters box
            const dLeft = Math.abs(this.x - box.minX);
            const dRight = Math.abs(box.maxX - this.x);
            const dTop = Math.abs(this.z - box.minZ);
            const dBot = Math.abs(box.maxZ - this.z);
            const m = Math.min(dLeft, dRight, dTop, dBot);
            if (m === dLeft) { nx = -1; overlap = dLeft + carRadius; }
            else if (m === dRight) { nx = 1; overlap = dRight + carRadius; }
            else if (m === dTop) { nz = -1; overlap = dTop + carRadius; }
            else { nz = 1; overlap = dBot + carRadius; }
          } else {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
            overlap = carRadius - dist;
          }
          this.x += nx * overlap;
          this.z += nz * overlap;
          const dot = this.vx * nx + this.vz * nz;
          if (dot < 0) {
            // Natural wall-slide rather than jarring invisible bounce
            this.vx -= 1.08 * dot * nx;
            this.vz -= 1.08 * dot * nz;
            this.vx *= 0.86;
            this.vz *= 0.86;
            if (Math.abs(dot) > 4.2 && this.crashCooldown <= 0) {
              this.crashCooldown = 0.25;
              this.shakeMag = Math.min(0.45, Math.abs(dot) * 0.02);
              simAudio.playCrash(Math.abs(dot));
              this.spawnSparks(closestX, this.y + 0.65, closestZ, nx, nz, Math.abs(dot));
            }
          }
        }
      }
    }

    // Keep showroom display turntables gently solid when driving inside
    for (const sc of this.world.showroomCars) {
      const dx = this.x - sc.worldX;
      const dz = this.z - sc.worldZ;
      const d = Math.hypot(dx, dz);
      if (d < 3.4 && d > 0.01) {
        const nx = dx / d;
        const nz = dz / d;
        this.x = sc.worldX + nx * 3.4;
        this.z = sc.worldZ + nz * 3.4;
        this.vx *= 0.4;
        this.vz *= 0.4;
      }
    }

    // Update traffic THEN resolve SOLID CAR-TO-CAR collisions!
    this.world.updateTraffic(dt, this.x, this.z, this.timeOfDay === 'night');
    this.resolveCarToCarCollisions();

    // Ramp, pier & terrain vertical physics + landing squash & thud audio
    this.wasGrounded = this.grounded;
    const groundY = this.sampleSurfaceHeight(this.x, this.z);
    if (this.y > groundY + 0.08 || this.vy > 0.2) {
      this.grounded = false;
      this.lastAirVy = this.vy;
      this.vy -= 18.5 * dt;
      this.y += this.vy * dt;
      if (this.y <= groundY) {
        const impactSpeed = Math.max(0, -this.vy);
        this.y = groundY;
        this.vy = 0;
        this.grounded = true;
        if (!this.wasGrounded && impactSpeed > 2.2) {
          this.heaveVel -= Math.min(3.4, impactSpeed * 0.26);
          this.shakeMag = Math.max(this.shakeMag, Math.min(0.32, impactSpeed * 0.022));
          simAudio.playLandingThud(impactSpeed);
        }
      }
    } else {
      const prevGround = this.sampleSurfaceHeight(prevX, prevZ);
      this.y = groundY;
      this.grounded = true;
      if (groundY < prevGround - 0.5 && Math.abs(vForward) > 10) {
        this.vy = Math.max(5.5, Math.abs(vForward) * 0.34);
        this.lastAirVy = this.vy;
        this.grounded = false;
      }
    }

    // Odometer & fuel
    const moved = Math.hypot(this.x - prevX, this.z - prevZ);
    this.odometerKm += moved / 1000;
    if (canDrive && Math.abs(throttle) > 0.1) {
      this.fuel = Math.max(0, this.fuel - dt * (0.28 + Math.abs(vForward) * 0.008));
    }

    // Drift detection, surface-colored dust/smoke & persistent asphalt skid marks!
    const speedMs = Math.hypot(this.vx, this.vz);
    const slip = Math.abs(vLateral);
    const drifting = this.grounded && speedMs > 5.5 && (slip > 3.0 || (handbrake && speedMs > 4.5));
    const kickingOffroadDust = this.grounded && this.offroadAmount > 0.3 && speedMs > 9;
    this.driftActive = drifting;
    if (drifting) {
      const pts = Math.round(slip * 18 * dt * 4);
      this.driftScore += pts;
      if (this.mission.status === 'active' && this.mission.type === 'driftzone') {
        this.mission.progress = Math.min(this.mission.goal, this.mission.progress + pts);
      }
      this.smokeSpawnTimer -= dt;
      if (this.smokeSpawnTimer <= 0) {
        this.smokeSpawnTimer = 0.04;
        this.spawnSmoke(
          this.x - _vecForward.x * 1.4,
          this.y + 0.22,
          this.z - _vecForward.z * 1.4,
          activeDustMat
        );
      }
      if (onAsphalt) {
        this.skidTimer -= dt;
        if (this.skidTimer <= 0) {
          this.skidTimer = 0.032;
          this.placeSkidMarks(spec.wheelTrack * 0.48, spec.wheelBase * 0.48);
        }
      }
    } else {
      if (kickingOffroadDust) {
        this.smokeSpawnTimer -= dt;
        if (this.smokeSpawnTimer <= 0) {
          this.smokeSpawnTimer = 0.065;
          this.spawnSmoke(
            this.x - _vecForward.x * 1.7,
            this.y + 0.2,
            this.z - _vecForward.z * 1.7,
            activeDustMat
          );
        }
      }
      if (this.driftScore > 0) {
        if (this.driftScore >= 250) {
          const bonus = Math.min(200, Math.round(this.driftScore * 0.09));
          this.cash += bonus;
          this.callbacks.onSaveChange({ cash: this.cash, odometerKm: this.odometerKm });
          this.showBanner(`Drift bonus +$${bonus}`);
        }
        this.driftScore = 0;
      }
    }

    // Update smoke/dust pool
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(0.65 + t * 2.25);
    }

    // Update impact spark pool
    for (const sp of this.sparkPool) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 14 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.scale.setScalar(Math.max(0.2, sp.life / sp.maxLife));
    }

    const absKmh = Math.abs(vForward) * 3.6;

    // Real 4-wheel terrain-normal slope alignment so the car tilts up ramps & hills naturally!
    let targetSlopePitch = 0;
    let targetSlopeRoll = 0;
    if (this.grounded) {
      const hFront = this.sampleSurfaceHeight(
        this.x + _vecForward.x * 1.55,
        this.z + _vecForward.z * 1.55
      );
      const hBack = this.sampleSurfaceHeight(
        this.x - _vecForward.x * 1.55,
        this.z - _vecForward.z * 1.55
      );
      const hLeft = this.sampleSurfaceHeight(
        this.x - _vecRight.x * 0.95,
        this.z - _vecRight.z * 0.95
      );
      const hRight = this.sampleSurfaceHeight(
        this.x + _vecRight.x * 0.95,
        this.z + _vecRight.z * 0.95
      );
      targetSlopePitch = THREE.MathUtils.clamp(Math.atan2(hFront - hBack, 3.1), -0.42, 0.42);
      targetSlopeRoll = THREE.MathUtils.clamp(Math.atan2(hRight - hLeft, 1.9), -0.35, 0.35);
    }
    this.slopePitch = THREE.MathUtils.damp(this.slopePitch, targetSlopePitch, 10, dt);
    this.slopeRoll = THREE.MathUtils.damp(this.slopeRoll, targetSlopeRoll, 10, dt);

    // Second-order spring-damper suspension (heave + lateral roll + longitudinal pitch)
    const targetRoll = THREE.MathUtils.clamp(
      -this.accelLatSmooth * 0.0046 -
        vLateral * 0.0085 -
        this.smoothSteer * Math.min(1, absKmh / 65) * 0.024,
      -0.11,
      0.11
    );
    const targetPitch = this.grounded
      ? THREE.MathUtils.clamp(
          this.accelLongSmooth * 0.0036 +
            (this.nitroActive ? 0.022 : 0) -
            (braking ? 0.018 : 0),
          -0.075,
          0.075
        )
      : THREE.MathUtils.clamp(this.vy * 0.024, -0.22, 0.22);

    // Subtle off-road suspension chatter when driving quickly across sand/dirt/grass
    if (this.grounded && this.offroadAmount > 0.25 && speedMs > 4) {
      const bump = Math.sin(this.elapsed * 32 + this.x * 0.9) * this.offroadAmount * Math.min(1, speedMs / 25);
      this.heaveVel += bump * 0.85 * dt;
      this.rollVel += Math.cos(this.elapsed * 21 + this.z * 0.8) * this.offroadAmount * 0.14 * dt;
    }

    const rollAcc = (targetRoll - this.bodyRoll) * 68 - this.rollVel * 10.6;
    this.rollVel += rollAcc * dt;
    this.bodyRoll = THREE.MathUtils.clamp(this.bodyRoll + this.rollVel * dt, -0.14, 0.14);

    const pitchAcc = (targetPitch - this.bodyPitch) * 58 - this.pitchVel * 9.8;
    this.pitchVel += pitchAcc * dt;
    this.bodyPitch = THREE.MathUtils.clamp(this.bodyPitch + this.pitchVel * dt, -0.24, 0.24);

    const heaveAcc = -this.heave * 72 - this.heaveVel * 10.5;
    this.heaveVel += heaveAcc * dt;
    this.heave = THREE.MathUtils.clamp(this.heave + this.heaveVel * dt, -0.18, 0.16);

    this.carRig.root.position.set(this.x, this.y, this.z);
    this.carRig.root.rotation.order = 'YXZ';
    this.carRig.root.rotation.y = this.heading;
    this.carRig.root.rotation.x = this.slopePitch;
    this.carRig.root.rotation.z = this.slopeRoll;
    this.carRig.bodyGroup.position.y = tuning.rideHeight + this.heave;
    this.carRig.bodyGroup.rotation.z = this.bodyRoll;
    this.carRig.bodyGroup.rotation.x = this.bodyPitch;

    this.wheelSpin -= (vForward / spec.wheelRadius) * dt;
    this.carRig.wheelPivots[0].rotation.y = this.steerAngle;
    this.carRig.wheelPivots[1].rotation.y = this.steerAngle;
    for (let i = 0; i < 4; i++) this.carRig.wheelMeshes[i].rotation.x = this.wheelSpin;

    this.carRig.setLights(
      this.headlightsOn,
      braking,
      this.signalMode === 'left' || this.signalMode === 'hazard',
      this.signalMode === 'right' || this.signalMode === 'hazard',
      this.timeOfDay === 'night',
      blinkOn
    );

    this.world.updateAnimated(this.elapsed, dt, this.x, this.z);
    this.updateOptionalMission(dt, absKmh);
    this.updateCamera(dt, speedMs);

    simAudio.update(
      this.rpm,
      Math.abs(throttle),
      drifting ? Math.min(1, slip / 10) : 0,
      this.engineOn,
      tuning.engineStage,
      this.nitroActive,
      absKmh,
      this.offroadAmount
    );

    // Broadcast live state to multiplayer server (~15 Hz throttled inside MultiplayerClient)
    this.mp.sendState(this.buildLocalSyncPayload(braking));

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.emitHud();
    }
  }

  private isOnPier(x: number, z: number): boolean {
    if (x >= 668 && x <= 964 && Math.abs(z) <= 17.5) return true;
    if (x > 964 && x <= WORLD_HALF_SIZE && !isOnHorizonIsland(x, z) && Math.abs(z) <= 13.5) return true;
    return false;
  }

  // Dual-sphere oriented capsule car-to-car collision! ZERO ghost pass-through!
  private resolveCarToCarCollisions() {
    const pFx = -Math.sin(this.heading);
    const pFz = -Math.cos(this.heading);
    const pOff = 1.2;
    const pRad = 1.15;

    for (const tc of this.world.traffic) {
      if (Math.abs(this.x - tc.x) > 5.5 || Math.abs(this.z - tc.z) > 5.5) continue;

      const tFx = -Math.sin(tc.heading);
      const tFz = -Math.cos(tc.heading);
      const tOff = 1.2;
      const tRad = 1.15;
      const minDist = pRad + tRad;

      const pPts: [number, number][] = [
        [this.x + pFx * pOff, this.z + pFz * pOff],
        [this.x - pFx * pOff, this.z - pFz * pOff],
      ];
      const tPts: [number, number][] = [
        [tc.x + tFx * tOff, tc.z + tFz * tOff],
        [tc.x - tFx * tOff, tc.z - tFz * tOff],
      ];

      let maxOverlap = 0;
      let hitNx = 0;
      let hitNz = 0;

      for (const [px, pz] of pPts) {
        for (const [tx, tz] of tPts) {
          const dx = px - tx;
          const dz = pz - tz;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist) {
            const d = Math.sqrt(dSq) || 0.001;
            const overlap = minDist - d;
            if (overlap > maxOverlap) {
              maxOverlap = overlap;
              hitNx = dx / d;
              hitNz = dz / d;
            }
          }
        }
      }

      if (maxOverlap > 0) {
        this.x += hitNx * maxOverlap * 0.65;
        this.z += hitNz * maxOverlap * 0.65;
        tc.x -= hitNx * maxOverlap * 0.35;
        tc.z -= hitNz * maxOverlap * 0.35;
        tc.mesh.position.set(tc.x, 0, tc.z);

        const tVx = tFx * tc.curSpeed * tc.dir;
        const tVz = tFz * tc.curSpeed * tc.dir;
        const relVx = this.vx - tVx;
        const relVz = this.vz - tVz;
        const relNormal = relVx * hitNx + relVz * hitNz;

        if (relNormal < 0) {
          const impulse = -1.25 * relNormal;
          this.vx += hitNx * impulse * 0.68;
          this.vz += hitNz * impulse * 0.68;
          tc.knockVx -= hitNx * impulse * 0.55;
          tc.knockVz -= hitNz * impulse * 0.55;
          tc.curSpeed *= 0.4;

          if (Math.abs(relNormal) > 3.2 && this.crashCooldown <= 0) {
            this.crashCooldown = 0.28;
            this.shakeMag = Math.min(0.55, Math.abs(relNormal) * 0.024);
            simAudio.playCrash(Math.abs(relNormal));
            this.spawnSparks(
              this.x - hitNx * 0.9,
              this.y + 0.65,
              this.z - hitNz * 0.9,
              hitNx,
              hitNz,
              Math.abs(relNormal)
            );
          }
        }
      }
    }

    // Solid collisions with remote multiplayer cars too (no pass-through!)
    for (const entry of this.remoteRigs.values()) {
      const dx = this.x - entry.curX;
      const dz = this.z - entry.curZ;
      const d = Math.hypot(dx, dz);
      const minD = 3.1;
      if (d < minD && d > 0.01) {
        const nx = dx / d;
        const nz = dz / d;
        const overlap = minD - d;
        this.x += nx * overlap;
        this.z += nz * overlap;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= 1.3 * vn * nx;
          this.vz -= 1.3 * vn * nz;
          this.vx *= 0.72;
          this.vz *= 0.72;
          if (Math.abs(vn) > 3.5 && this.crashCooldown <= 0) {
            this.crashCooldown = 0.28;
            this.shakeMag = Math.min(0.45, Math.abs(vn) * 0.02);
            simAudio.playCrash(Math.abs(vn));
            this.spawnSparks(
              this.x - nx * 1.1,
              this.y + 0.65,
              this.z - nz * 1.1,
              nx,
              nz,
              Math.abs(vn)
            );
          }
        }
      }
    }
  }

  private placeSkidMarks(halfTrack: number, rearOffset: number) {
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);
    for (const side of [-1, 1]) {
      const m = this.skidMeshes[this.skidIndex];
      this.skidIndex = (this.skidIndex + 1) % this.skidMeshes.length;
      m.visible = true;
      m.position.set(
        this.x - fx * rearOffset + rx * halfTrack * side,
        this.y + 0.072,
        this.z - fz * rearOffset + rz * halfTrack * side
      );
      m.rotation.y = this.heading;
    }
  }

  private sampleSurfaceHeight(x: number, z: number): number {
    if (this.isOnPier(x, z)) return 0.3;
    let h = outerGroundHeightAt(x, z);
    for (const ramp of this.world.ramps) {
      const rx = x - ramp.x;
      const rz = z - ramp.z;
      if (ramp.dir === 'north') {
        if (Math.abs(rx) <= ramp.width * 0.5 && Math.abs(rz) <= ramp.length * 0.5) {
          const t = (ramp.length * 0.5 - rz) / ramp.length;
          h = Math.max(h, t * ramp.height + 0.1);
        }
      } else {
        if (Math.abs(rz) <= ramp.width * 0.5 && Math.abs(rx) <= ramp.length * 0.5) {
          const t = (rx + ramp.length * 0.5) / ramp.length;
          h = Math.max(h, t * ramp.height + 0.1);
        }
      }
    }
    return h;
  }

  private spawnSmoke(x: number, y: number, z: number, mat?: THREE.MeshBasicMaterial) {
    const puff = this.smokePool.find((p) => p.life <= 0);
    if (!puff) return;
    puff.life = puff.maxLife;
    puff.mesh.material = mat ?? this.smokeMat;
    puff.mesh.visible = true;
    puff.mesh.position.set(x + (Math.random() - 0.5) * 1.1, y, z + (Math.random() - 0.5) * 1.1);
    puff.vx = (Math.random() - 0.5) * 1.6;
    puff.vy = 1.2 + Math.random() * 1.2;
    puff.vz = (Math.random() - 0.5) * 1.6;
  }

  private spawnSparks(x: number, y: number, z: number, nx: number, nz: number, impactSpeed: number) {
    const count = Math.min(9, Math.max(3, Math.round(impactSpeed * 0.45)));
    let spawned = 0;
    for (const sp of this.sparkPool) {
      if (sp.life > 0) continue;
      sp.life = sp.maxLife * (0.65 + Math.random() * 0.55);
      sp.mesh.visible = true;
      sp.mesh.position.set(
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.4
      );
      const speed = 3.5 + Math.random() * 6.5 + Math.min(5, impactSpeed * 0.25);
      sp.vx = nx * speed + (Math.random() - 0.5) * 6;
      sp.vy = 2.2 + Math.random() * 4.5;
      sp.vz = nz * speed + (Math.random() - 0.5) * 6;
      sp.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updateOptionalMission(dt: number, speedKmh: number) {
    if (this.mission.status === 'completed') {
      this.mission.completedTimer -= dt;
      if (this.mission.completedTimer <= 0) {
        this.mission = this.createIdleMission();
        this.world.setMissionMarker(false, 0, 0, 4);
      }
      return;
    }
    if (this.mission.status !== 'active') return;

    this.world.missionRing.rotation.z += dt * 1.2;
    const dist = Math.hypot(this.x - this.mission.targetX, this.z - this.mission.targetZ);

    if (this.mission.type === 'parking') {
      if (dist <= this.mission.radius && speedKmh < 6) {
        this.mission.holdTimer += dt;
        this.mission.progress = Math.min(1, this.mission.holdTimer / 1.2);
        if (this.mission.holdTimer >= 1.2) this.completeMission();
      } else {
        this.mission.holdTimer = Math.max(0, this.mission.holdTimer - dt);
        this.mission.progress = this.mission.holdTimer / 1.2;
      }
    } else if (this.mission.type === 'speedtrap') {
      if (dist <= this.mission.radius && speedKmh >= 110) this.completeMission();
    } else if (this.mission.type === 'checkpoints') {
      if (dist <= this.mission.radius) {
        this.mission.progress += 1;
        if (this.mission.progress >= this.mission.goal) this.completeMission();
        else {
          const [nx, nz] = CHECKPOINT_ROUTE[this.mission.progress];
          this.mission.targetX = nx;
          this.mission.targetZ = nz;
          this.world.setMissionMarker(true, nx, nz, this.mission.radius, 0x06b6d4);
          simAudio.playCash();
          this.showBanner(`Checkpoint ${this.mission.progress}/${this.mission.goal}`);
        }
      }
    } else if (this.mission.type === 'driftzone') {
      if (this.mission.progress >= this.mission.goal) this.completeMission();
    }
  }

  private completeMission() {
    this.cash += this.mission.reward;
    this.mission.status = 'completed';
    this.mission.completedTimer = 2.6;
    this.world.setMissionMarker(false, 0, 0, 4);
    simAudio.playCash();
    this.callbacks.onSaveChange({ cash: this.cash, odometerKm: this.odometerKm });
    this.showBanner(`${this.mission.label} complete +$${this.mission.reward}`);
    this.emitHud();
  }

  private updateCamera(dt: number, speedMs: number) {
    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const shakeX = (Math.random() - 0.5) * this.shakeMag;
    const shakeY = (Math.random() - 0.5) * this.shakeMag;

    if (this.cameraMode === 'chase' || this.cameraMode === 'sport') {
      // Smoothly re-center drag-look camera behind car after 1.6s when driving (just like GTA V!)
      if (!this.draggingLook && this.elapsed - this.lastLookDragAt > 1.6 && speedMs > 1.2) {
        this.chaseLookYaw = THREE.MathUtils.damp(this.chaseLookYaw, 0, 3.2, dt);
        this.chaseLookPitch = THREE.MathUtils.damp(this.chaseLookPitch, 0, 3.2, dt);
      }

      const baseDist = this.cameraMode === 'sport' ? 5.6 : this.chaseDist;
      const dist = baseDist + Math.min(1.4, speedMs * 0.03);
      const baseHeight = this.cameraMode === 'sport' ? 2.05 : 2.85;
      const camYaw = this.heading + this.chaseLookYaw;
      const elev = Math.max(0.95, baseHeight + Math.sin(this.chaseLookPitch) * 3.8);

      const cx = this.x + Math.sin(camYaw) * dist;
      const cz = this.z + Math.cos(camYaw) * dist;
      _camDesired.set(cx, this.y + elev, cz);
      _camTarget.set(
        this.x + fwdX * (speedMs > 2 ? 4.4 : 1.5),
        this.y + 1.15,
        this.z + fwdZ * (speedMs > 2 ? 4.4 : 1.5)
      );
      const damp = 1 - Math.exp(-(this.draggingLook ? 16 : 9.8 + Math.min(4.2, speedMs * 0.08)) * dt);
      this.camPos.lerp(_camDesired, damp);
      this.camLook.lerp(_camTarget, damp);
      this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
      this.camera.lookAt(this.camLook);

      const targetFov = 62 + Math.min(18, speedMs * 0.3) + (this.nitroActive ? 7 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'hood') {
      const spec = getCarSpec(this.activeCarId);
      const tuning = this.tuningByCar[this.activeCarId];
      _camDesired.set(
        this.x + fwdX * 0.32,
        this.y + spec.bodyHeight + spec.wheelRadius + 0.58 + tuning.rideHeight,
        this.z + fwdZ * 0.32
      );
      _camTarget.set(this.x + fwdX * 22, this.y + 1.15, this.z + fwdZ * 22);
      this.camera.position.copy(_camDesired);
      this.camera.lookAt(_camTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + (this.nitroActive ? 6 : 0), 6, dt);
      this.camera.updateProjectionMatrix();
    } else {
      const ox = this.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const oy = this.y + Math.sin(this.orbitPitch) * this.orbitDist + 0.72;
      const oz = this.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      _camDesired.set(ox, Math.max(0.65, oy), oz);
      this.camPos.lerp(_camDesired, 1 - Math.exp(-9 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.x, this.y + 0.95, this.z);
    }
  }

  private buildDriverCharacter(): THREE.Group {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.65 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.52, metalness: 0.08 });
    const hoodieTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x221914, roughness: 0.8 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x05080d, roughness: 0.08, metalness: 0.88 });
    this.driverDisposables.push(skinMat, jacketMat, hoodieTrimMat, pantsMat, shoeMat, hairMat, visorMat);

    const trackMesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      this.driverDisposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = !this.isSoftwareGl;
      return m;
    };

    // Sculpted athletic torso + dark techwear chest strap / backpack
    const torso = trackMesh(new THREE.CapsuleGeometry(0.22, 0.36, 8, 14), jacketMat);
    torso.scale.set(1.12, 1, 0.72);
    torso.position.set(0, 1.15, 0);
    g.add(torso);

    const collar = trackMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 12), hoodieTrimMat);
    collar.position.set(0, 1.48, 0);
    g.add(collar);

    const pack = trackMesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), hoodieTrimMat);
    pack.position.set(0, 1.18, 0.18);
    g.add(pack);

    // Rounded head + styled hair cap + reflective sunglasses visor
    const head = trackMesh(new THREE.SphereGeometry(0.165, 16, 12), skinMat);
    head.position.set(0, 1.66, 0);
    g.add(head);

    const hair = trackMesh(new THREE.SphereGeometry(0.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 1.68, 0.02);
    hair.rotation.x = -0.22;
    g.add(hair);

    const shades = trackMesh(new THREE.BoxGeometry(0.24, 0.065, 0.08), visorMat);
    shades.position.set(0, 1.66, -0.14);
    g.add(shades);

    // Rounded capsule legs + sculpted sneakers
    const leftLeg = trackMesh(new THREE.CapsuleGeometry(0.085, 0.56, 6, 12), pantsMat);
    leftLeg.position.set(-0.12, 0.48, 0);
    g.add(leftLeg);
    const lShoe = trackMesh(new THREE.CapsuleGeometry(0.068, 0.13, 5, 10).rotateX(Math.PI / 2), shoeMat);
    lShoe.position.set(0, -0.35, -0.055);
    leftLeg.add(lShoe);

    const rightLeg = trackMesh(new THREE.CapsuleGeometry(0.085, 0.56, 6, 12), pantsMat);
    rightLeg.position.set(0.12, 0.48, 0);
    g.add(rightLeg);
    const rShoe = trackMesh(new THREE.CapsuleGeometry(0.068, 0.13, 5, 10).rotateX(Math.PI / 2), shoeMat);
    rShoe.position.set(0, -0.35, -0.055);
    rightLeg.add(rShoe);

    // Rounded jacket sleeves / arms
    const leftArm = trackMesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 10), jacketMat);
    leftArm.position.set(-0.32, 1.15, 0);
    g.add(leftArm);

    const rightArm = trackMesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 10), jacketMat);
    rightArm.position.set(0.32, 1.15, 0);
    g.add(rightArm);

    this.driverLimbs = { leftArm, rightArm, leftLeg, rightLeg };
    return g;
  }

  private buildLocalSyncPayload(braking: boolean) {
    return {
      name: this.playerName,
      carId: this.activeCarId,
      paintHex: this.tuningByCar[this.activeCarId].paintHex,
      x: this.onFoot ? this.footX : this.x,
      y: this.y,
      z: this.onFoot ? this.footZ : this.z,
      heading: this.onFoot ? this.footYaw : this.heading,
      speedKmh: Math.round(Math.hypot(this.vx, this.vz) * 3.6),
      headlightsOn: this.headlightsOn,
      braking,
      signalMode: this.signalMode,
      doorsOpen: this.doorsOpen,
      hoodOpen: this.hoodOpen,
      trunkOpen: this.trunkOpen,
      onFoot: this.onFoot,
    };
  }

  private makeNameSprite(name: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(14, 10, 228, 44, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 16), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.4, 0.85, 1);
    sprite.position.set(0, 2.75, 0);
    return { sprite, tex };
  }

  private syncRemoteRigs(players: RemotePlayerState[]) {
    const activeIds = new Set(players.map((p) => p.id));
    for (const [id, entry] of this.remoteRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        entry.labelTex.dispose();
        (entry.label.material as THREE.SpriteMaterial).dispose();
        this.remoteRigs.delete(id);
      }
    }

    for (const p of players) {
      const existing = this.remoteRigs.get(p.id);
      if (existing) {
        if (existing.carId !== p.carId) {
          this.scene.remove(existing.rig.root);
          existing.rig.dispose();
          const tuning = { ...getDefaultTuning(p.carId), paintHex: p.paintHex };
          const rig = buildCarRig(p.carId, tuning, this.textures, this.isSoftwareGl, true);
          rig.root.add(existing.label);
          this.scene.add(rig.root);
          existing.rig = rig;
          existing.carId = p.carId;
          existing.paintHex = p.paintHex;
        } else if (existing.paintHex !== p.paintHex) {
          existing.rig.applyTuning({ ...getDefaultTuning(p.carId), paintHex: p.paintHex });
          existing.paintHex = p.paintHex;
        }
        if (existing.name !== p.name) {
          const oldTex = existing.labelTex;
          const oldMat = existing.label.material as THREE.SpriteMaterial;
          const { sprite, tex } = this.makeNameSprite(p.name);
          existing.rig.root.remove(existing.label);
          existing.rig.root.add(sprite);
          existing.label = sprite;
          existing.labelTex = tex;
          existing.name = p.name;
          oldTex.dispose();
          oldMat.dispose();
        }
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.targetZ = p.z;
        existing.targetHeading = p.heading;
        existing.state = p;
      } else {
        const tuning = { ...getDefaultTuning(p.carId), paintHex: p.paintHex };
        const rig = buildCarRig(p.carId, tuning, this.textures, this.isSoftwareGl, true);
        const { sprite, tex } = this.makeNameSprite(p.name);
        rig.root.add(sprite);
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.heading;
        this.scene.add(rig.root);
        this.remoteRigs.set(p.id, {
          rig,
          label: sprite,
          labelTex: tex,
          carId: p.carId,
          paintHex: p.paintHex,
          name: p.name,
          curX: p.x,
          curY: p.y,
          curZ: p.z,
          curHeading: p.heading,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetHeading: p.heading,
          state: p,
        });
      }
    }
  }

  private updateRemoteRigs(dt: number, blinkOn: boolean) {
    const t = 1 - Math.exp(-12 * dt);
    for (const entry of this.remoteRigs.values()) {
      entry.curX += (entry.targetX - entry.curX) * t;
      entry.curY += (entry.targetY - entry.curY) * t;
      entry.curZ += (entry.targetZ - entry.curZ) * t;
      let diff = entry.targetHeading - entry.curHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.curHeading += diff * t;

      entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
      entry.rig.root.rotation.y = entry.curHeading;
      entry.rig.setOpenables(
        entry.state.doorsOpen,
        entry.state.hoodOpen,
        entry.state.trunkOpen,
        dt
      );
      entry.rig.setLights(
        entry.state.headlightsOn,
        entry.state.braking,
        entry.state.signalMode === 'left' || entry.state.signalMode === 'hazard',
        entry.state.signalMode === 'right' || entry.state.signalMode === 'hazard',
        this.timeOfDay === 'night',
        blinkOn
      );
    }
  }

  private clearRemoteRigs() {
    for (const entry of this.remoteRigs.values()) {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
      entry.labelTex.dispose();
      (entry.label.material as THREE.SpriteMaterial).dispose();
    }
    this.remoteRigs.clear();
  }

  private emitHud() {
    const px = this.onFoot ? this.footX : this.x;
    const pz = this.onFoot ? this.footZ : this.z;

    const mapEntities: MiniMapEntity[] = [];
    for (const d of DEALERSHIPS) {
      mapEntities.push({ x: d.x, z: d.z, kind: 'dealer' });
    }
    for (const gs of GAS_STATIONS) {
      mapEntities.push({ x: gs.x, z: gs.z, kind: 'gas' });
    }
    mapEntities.push(
      { x: RAMP_PARK_POS.x, z: RAMP_PARK_POS.z, kind: 'ramp' },
      { x: DESERT_JUMP_POS.x, z: DESERT_JUMP_POS.z, kind: 'ramp' },
      { x: ROUNDABOUT_POS.x, z: ROUNDABOUT_POS.z, kind: 'landmark' },
      { x: FERRIS_PARK_POS.x, z: FERRIS_PARK_POS.z, kind: 'landmark' },
      { x: LIGHTHOUSE_POS.x, z: LIGHTHOUSE_POS.z, kind: 'landmark' }
    );
    for (const c of OUTER_CITIES) {
      mapEntities.push({ x: c.x, z: c.z, kind: 'landmark' });
      mapEntities.push({ x: c.fuelPos.x, z: c.fuelPos.z, kind: 'gas' });
    }
    for (const tc of this.world.traffic) {
      mapEntities.push({ x: tc.x, z: tc.z, kind: 'traffic' });
    }
    for (const entry of this.remoteRigs.values()) {
      mapEntities.push({ x: entry.curX, z: entry.curZ, kind: 'player' });
    }
    if (this.mission.status === 'active') {
      mapEntities.push({ x: this.mission.targetX, z: this.mission.targetZ, kind: 'mission' });
    }

    this.callbacks.onHudUpdate({
      started: this.started,
      cash: this.cash,
      odometerKm: this.odometerKm,
      speedKmh: Math.round(Math.hypot(this.vx, this.vz) * 3.6),
      rpm: this.rpm,
      gear: this.gear,
      fuel: this.fuel,
      nitro: this.nitro,
      nitroActive: this.nitroActive,
      engineOn: this.engineOn,
      headlightsOn: this.headlightsOn,
      handbrakeOn: this.keys.has('Space') || this.touchHandbrake,
      signalMode: this.signalMode,
      doorsOpen: this.doorsOpen,
      hoodOpen: this.hoodOpen,
      trunkOpen: this.trunkOpen,
      onFoot: this.onFoot,
      nearCar: this.isNearCar(),
      driveMode: this.driveMode,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      graphicsQuality: this.graphicsQuality,
      muted: this.muted,
      activeCarId: this.activeCarId,
      ownedCars: [...this.ownedCars],
      tuning: { ...this.tuningByCar[this.activeCarId] },
      playerX: px,
      playerZ: pz,
      playerHeading: this.onFoot ? this.footYaw : this.heading,
      biomeLabel: getBiomeAt(px, pz).label,
      driftScore: this.driftScore,
      driftActive: this.driftActive,
      nearGasStation: this.isNearGasStation(),
      nearDealerName: this.findNearDealerName(),
      nearbyShowroomCar: this.findNearbyShowroomCar(),
      airborne: !this.grounded,
      statusBanner: this.statusBanner,
      mission: { ...this.mission },
      mapEntities,
      mpStatus: this.mpStatus,
      mpRoom: this.mpRoom,
      mpPlayerName: this.playerName,
      mpSelfId: this.mpSelfId,
      remotePlayers: [...this.remotePlayers],
      chatMessages: [...this.chatMessages],
    });
  }
}
