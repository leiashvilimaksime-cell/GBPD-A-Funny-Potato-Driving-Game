export type CarId = 'coupe' | 'urban' | 'sedan' | 'kuro' | 'suv' | 'pickup' | 'gt' | 'spyder';
export type CarArchetype = 'coupe' | 'hatch' | 'sedan' | 'suv' | 'pickup' | 'gt' | 'spyder';
export type DriveMode = 'grip' | 'drift' | 'awd';
export type CameraMode = 'chase' | 'sport' | 'hood' | 'orbit';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type GraphicsQuality = 'realistic' | 'balanced' | 'low';
export type MissionType = 'none' | 'parking' | 'speedtrap' | 'checkpoints' | 'driftzone';
export type SignalMode = 'off' | 'left' | 'right' | 'hazard';
export type DealershipId = 'metro' | 'drift' | 'offroad' | 'exotic';

export type BiomeId =
  | 'downtown'
  | 'euro'
  | 'coastal'
  | 'desert'
  | 'mountain'
  | 'circuit'
  | 'highway'
  | 'alpine'
  | 'saltflats'
  | 'badlands'
  | 'oceanbridge'
  | 'island';

export type TeleportPlace =
  | 'metro'
  | 'drift'
  | 'offroad'
  | 'exotic'
  | 'gas'
  | 'plaza'
  | 'ramps'
  | 'euro'
  | 'beach'
  | 'desert'
  | 'circuit'
  | 'alpineEnd'
  | 'southEnd'
  | 'westEnd'
  | 'islandEnd'
  | 'northport'
  | 'mirage'
  | 'mesavista'
  | 'horizonbay';

export interface CarSpec {
  id: CarId;
  archetype: CarArchetype;
  dealershipId: DealershipId;
  name: string;
  category: string;
  price: number;
  baseSpeed: number;
  baseAccel: number;
  baseGrip: number;
  length: number;
  width: number;
  bodyHeight: number;
  wheelRadius: number;
  wheelBase: number;
  wheelTrack: number;
  defaultColor: string;
  hasDefaultSpoiler: boolean;
}

export interface DealershipDef {
  id: DealershipId;
  name: string;
  subtitle: string;
  biomeLabel: string;
  x: number;
  z: number;
  /** Direction the open glass storefront faces ('south' = +Z, 'north' = -Z, 'east' = +X, 'west' = -X) */
  facing: 'south' | 'north' | 'east' | 'west';
  accentHex: string;
  floorHex: string;
  cars: CarId[];
  teleportPos: { x: number; z: number; heading: number };
}

export interface CarTuning {
  paintHex: string;
  wheelHex: string;
  tintOpacity: number;
  spoiler: boolean;
  rideHeight: number;
  camberDeg: number;
  engineStage: number;
  underglowHex: string | null;
}

export interface MissionState {
  type: MissionType;
  label: string;
  instruction: string;
  targetX: number;
  targetZ: number;
  radius: number;
  progress: number;
  goal: number;
  reward: number;
  holdTimer: number;
  status: 'idle' | 'active' | 'completed';
  completedTimer: number;
}

export interface MiniMapEntity {
  x: number;
  z: number;
  kind: 'traffic' | 'gas' | 'dealer' | 'ramp' | 'mission' | 'landmark' | 'player';
}

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

export interface RemotePlayerState {
  id: string;
  room: string;
  name: string;
  carId: CarId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  headlightsOn: boolean;
  braking: boolean;
  signalMode: SignalMode;
  doorsOpen: boolean;
  hoodOpen: boolean;
  trunkOpen: boolean;
  onFoot: boolean;
}

export interface ChatMessage {
  id: string;
  name: string;
  text: string;
  ts: number;
}

export interface NearbyShowroomCar {
  carId: CarId;
  dealershipId: DealershipId;
  dealershipName: string;
}

export interface HudSnapshot {
  started: boolean;
  cash: number;
  odometerKm: number;
  speedKmh: number;
  rpm: number;
  gear: string;
  fuel: number;
  nitro: number;
  nitroActive: boolean;
  engineOn: boolean;
  headlightsOn: boolean;
  handbrakeOn: boolean;
  signalMode: SignalMode;
  doorsOpen: boolean;
  hoodOpen: boolean;
  trunkOpen: boolean;
  onFoot: boolean;
  nearCar: boolean;
  driveMode: DriveMode;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  activeCarId: CarId;
  ownedCars: CarId[];
  tuning: CarTuning;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  biomeLabel: string;
  driftScore: number;
  driftActive: boolean;
  nearGasStation: boolean;
  nearDealerName: string | null;
  nearbyShowroomCar: NearbyShowroomCar | null;
  airborne: boolean;
  statusBanner: string | null;
  mission: MissionState;
  mapEntities: MiniMapEntity[];
  mpStatus: ConnectionStatus;
  mpRoom: string;
  mpPlayerName: string;
  mpSelfId: string | null;
  remotePlayers: RemotePlayerState[];
  chatMessages: ChatMessage[];
}

export interface SaveData {
  cash: number;
  odometerKm: number;
  ownedCars: CarId[];
  activeCarId: CarId;
  tuningByCar: Record<CarId, CarTuning>;
  timeOfDay: TimeOfDay;
  driveMode: DriveMode;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  playerName: string;
}
