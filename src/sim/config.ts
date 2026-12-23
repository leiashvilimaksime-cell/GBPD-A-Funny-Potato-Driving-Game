import {
  BiomeId,
  CarId,
  CarSpec,
  CarTuning,
  DealershipDef,
  DealershipId,
  TeleportPlace,
} from './types';

// True 1:1 scale 90 km x 90 km open world (-45,000 m to +45,000 m)
export const WORLD_HALF_SIZE = 45000;
export const WORLD_SIZE_KM = 90;
export const HIGHWAY_OUTPOST_INTERVAL = 5000; // Rest stop + fuel + km gantry every 5 km
export const ISLAND_CENTER_X = 44600;
export const ISLAND_RADIUS = 420;

export const ROAD_WIDTH = 14;
export const HIGHWAY_WIDTH = 20;
export const CITY_ROADS = [-180, -90, 0, 90, 180];
export const RING_ROAD = 640;

// Key Landmarks across the core CPM 2 metro region
export const ROUNDABOUT_POS = { x: 0, z: -400, radius: 44 };
export const CIRCUIT_CENTER = { x: 360, z: 390 };
export const BEACH_SHORE_X = 760;
export const OCEAN_LEVEL = -1.25;
export const PLAZA_POS = { x: 45, z: 45 };
export const RAMP_PARK_POS = { x: -135, z: 45 };
export const DESERT_JUMP_POS = { x: -410, z: 320 };
export const FERRIS_PARK_POS = { x: -340, z: -135 };
export const LIGHTHOUSE_POS = { x: 790, z: -340 };
export const TOLL_GATE_Z = 260;

export const GAS_STATIONS: { id: string; label: string; x: number; z: number }[] = [
  { id: 'downtown', label: 'Downtown Fuel', x: 45, z: -45 },
  { id: 'desert', label: 'Desert Oasis Fuel', x: -360, z: 545 },
  { id: 'coastal', label: 'Coastal Bay Fuel', x: 545, z: 140 },
];

export interface OuterCityDef {
  id: 'northport' | 'mirage' | 'mesavista' | 'horizonbay';
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  axis: 'ns' | 'ew' | 'island';
  accentHex: string;
  style: 'alpine' | 'desert' | 'western' | 'coastal';
  fuelPos: { x: number; z: number; label: string };
}

export const OUTER_CITIES: OuterCityDef[] = [
  {
    id: 'northport',
    name: 'Northport',
    subtitle: 'Alpine City · 12.5 km N',
    x: 0,
    z: -12500,
    radius: 260,
    axis: 'ns',
    accentHex: '#38BDF8',
    style: 'alpine',
    fuelPos: { x: 49, z: -12548, label: 'NORTHPORT FUEL' },
  },
  {
    id: 'mirage',
    name: 'Mirage City',
    subtitle: 'Desert City · 12.5 km S',
    x: 0,
    z: 12500,
    radius: 260,
    axis: 'ns',
    accentHex: '#F59E0B',
    style: 'desert',
    fuelPos: { x: -49, z: 12452, label: 'MIRAGE FUEL' },
  },
  {
    id: 'mesavista',
    name: 'Mesa Vista',
    subtitle: 'Canyon City · 12.5 km W',
    x: -12500,
    z: 0,
    radius: 260,
    axis: 'ew',
    accentHex: '#F97316',
    style: 'western',
    fuelPos: { x: -12548, z: 49, label: 'MESA FUEL' },
  },
  {
    id: 'horizonbay',
    name: 'Horizon Bay',
    subtitle: 'Island City · 45 km E',
    x: ISLAND_CENTER_X,
    z: 0,
    radius: 340,
    axis: 'island',
    accentHex: '#06B6D4',
    style: 'coastal',
    fuelPos: { x: ISLAND_CENTER_X + 60, z: -52, label: 'ISLAND FUEL' },
  },
];

// Backward-compatible primary spots
export const GAS_STATION_POS = GAS_STATIONS[0];
export const GARAGE_POS = { x: -45, z: -45 };

export const DEALERSHIPS: DealershipDef[] = [
  {
    id: 'metro',
    name: 'Metro Motors',
    subtitle: 'Daily & Street',
    biomeLabel: 'Downtown City',
    x: -45,
    z: -45,
    facing: 'south',
    accentHex: '#06B6D4',
    floorHex: '#1F2631',
    cars: ['coupe', 'urban'],
    teleportPos: { x: -45, z: -10, heading: 0 },
  },
  {
    id: 'drift',
    name: 'Midnight Drift Auto',
    subtitle: 'JDM & Drift Icons',
    biomeLabel: 'Euro Boulevard',
    x: 135,
    z: -360,
    facing: 'west',
    accentHex: '#F59E0B',
    floorHex: '#1A1E27',
    cars: ['sedan', 'kuro'],
    teleportPos: { x: 96, z: -360, heading: -Math.PI / 2 },
  },
  {
    id: 'offroad',
    name: 'Canyon 4x4 Outfitters',
    subtitle: 'SUVs & Off-Roaders',
    biomeLabel: 'Red Rock Desert',
    x: -140,
    z: 550,
    facing: 'south',
    accentHex: '#EA580C',
    floorHex: '#2C241E',
    cars: ['suv', 'pickup'],
    teleportPos: { x: -140, z: 590, heading: Math.PI },
  },
  {
    id: 'exotic',
    name: 'Apex Exotic Gallery',
    subtitle: 'Luxury & Hypercars',
    biomeLabel: 'Coastal Beach',
    x: 545,
    z: -140,
    facing: 'east',
    accentHex: '#38BDF8',
    floorHex: '#E5E9F0',
    cars: ['gt', 'spyder'],
    teleportPos: { x: 586, z: -140, heading: Math.PI / 2 },
  },
];

export const TELEPORT_SPOTS: Record<
  TeleportPlace,
  { x: number; z: number; heading: number; label: string }
> = {
  metro: { x: -45, z: -10, heading: 0, label: 'Metro Motors' },
  drift: { x: 92, z: -360, heading: -Math.PI / 2, label: 'Drift Dealer' },
  offroad: { x: -140, z: 592, heading: 0, label: '4x4 Dealer' },
  exotic: { x: 588, z: -140, heading: Math.PI / 2, label: 'Exotic Dealer' },
  gas: { x: 45, z: -12, heading: 0, label: 'Gas Station' },
  plaza: { x: 45, z: 45, heading: Math.PI / 2, label: 'Parking Plaza' },
  ramps: { x: -135, z: 68, heading: 0, label: 'Stunt Park' },
  euro: { x: 0, z: -328, heading: 0, label: 'Euro Arch' },
  beach: { x: 710, z: 0, heading: -Math.PI / 2, label: 'Beach Pier' },
  desert: { x: -360, z: 500, heading: 0, label: 'Red Rock Desert' },
  circuit: { x: 360, z: 245, heading: -Math.PI / 2, label: 'Race Circuit' },
  alpineEnd: { x: 0, z: -44650, heading: Math.PI, label: 'Alpine Peak (45 km N)' },
  southEnd: { x: 0, z: 44650, heading: 0, label: 'Salt Flats (45 km S)' },
  westEnd: { x: -44650, z: 0, heading: -Math.PI / 2, label: 'Mesa Ridge (45 km W)' },
  islandEnd: { x: 44420, z: 0, heading: Math.PI / 2, label: 'Horizon Island (45 km E)' },
  northport: { x: 0, z: -12360, heading: 0, label: 'Northport City (12.5 km N)' },
  mirage: { x: 0, z: 12360, heading: Math.PI, label: 'Mirage City (12.5 km S)' },
  mesavista: { x: -12360, z: 0, heading: Math.PI / 2, label: 'Mesa Vista City (12.5 km W)' },
  horizonbay: { x: ISLAND_CENTER_X - 180, z: 0, heading: -Math.PI / 2, label: 'Horizon Bay City (45 km E)' },
};

export const PAINT_PRESETS = [
  { id: 'crimson', label: 'Crimson', hex: '#D92638' },
  { id: 'pearl', label: 'Pearl White', hex: '#E9EDF2' },
  { id: 'midnight', label: 'Midnight Blue', hex: '#1B4A8A' },
  { id: 'emerald', label: 'Emerald', hex: '#147A53' },
  { id: 'yellow', label: 'Solar Yellow', hex: '#EAB308' },
  { id: 'obsidian', label: 'Obsidian', hex: '#1F242C' },
  { id: 'sunset', label: 'Sunset Orange', hex: '#EA580C' },
  { id: 'silver', label: 'Titanium', hex: '#94A3B8' },
  { id: 'bayside', label: 'Bayside Cyan', hex: '#0284C7' },
  { id: 'bronze', label: 'Desert Bronze', hex: '#8A5A3C' },
];

export const WHEEL_PRESETS = [
  { id: 'alloy', label: 'Silver Alloy', hex: '#CBD5E1' },
  { id: 'black', label: 'Gloss Black', hex: '#1E242B' },
  { id: 'bronze', label: 'Bronze Gold', hex: '#B48342' },
  { id: 'white', label: 'Racing White', hex: '#F1F5F9' },
];

export const UNDERGLOW_PRESETS: { id: string; label: string; hex: string | null }[] = [
  { id: 'off', label: 'Off', hex: null },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4' },
  { id: 'amber', label: 'Amber', hex: '#F59E0B' },
  { id: 'magenta', label: 'Magenta', hex: '#E11D84' },
  { id: 'green', label: 'Green', hex: '#10B981' },
];

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'coupe',
    archetype: 'coupe',
    dealershipId: 'metro',
    name: 'Apex Coupe',
    category: 'Street Sport',
    price: 0,
    baseSpeed: 47,
    baseAccel: 18.5,
    baseGrip: 7.4,
    length: 4.5,
    width: 1.98,
    bodyHeight: 0.68,
    wheelRadius: 0.36,
    wheelBase: 2.75,
    wheelTrack: 1.82,
    defaultColor: '#D92638',
    hasDefaultSpoiler: true,
  },
  {
    id: 'urban',
    archetype: 'hatch',
    dealershipId: 'metro',
    name: 'Urban RS',
    category: 'Hot Hatch',
    price: 950,
    baseSpeed: 44,
    baseAccel: 19,
    baseGrip: 7.8,
    length: 4.18,
    width: 1.9,
    bodyHeight: 0.72,
    wheelRadius: 0.34,
    wheelBase: 2.6,
    wheelTrack: 1.76,
    defaultColor: '#E9EDF2',
    hasDefaultSpoiler: true,
  },
  {
    id: 'sedan',
    archetype: 'sedan',
    dealershipId: 'drift',
    name: 'Drift S4',
    category: 'Tuned Sedan',
    price: 1200,
    baseSpeed: 50,
    baseAccel: 20.5,
    baseGrip: 6.4,
    length: 4.68,
    width: 1.94,
    bodyHeight: 0.72,
    wheelRadius: 0.35,
    wheelBase: 2.86,
    wheelTrack: 1.8,
    defaultColor: '#1B4A8A',
    hasDefaultSpoiler: true,
  },
  {
    id: 'kuro',
    archetype: 'coupe',
    dealershipId: 'drift',
    name: 'Kuro R34',
    category: 'JDM Legend',
    price: 2400,
    baseSpeed: 54,
    baseAccel: 22,
    baseGrip: 6.9,
    length: 4.58,
    width: 1.96,
    bodyHeight: 0.66,
    wheelRadius: 0.35,
    wheelBase: 2.74,
    wheelTrack: 1.84,
    defaultColor: '#0284C7',
    hasDefaultSpoiler: true,
  },
  {
    id: 'suv',
    archetype: 'suv',
    dealershipId: 'offroad',
    name: 'G-Titan',
    category: 'Luxury SUV',
    price: 2200,
    baseSpeed: 44,
    baseAccel: 17,
    baseGrip: 6.9,
    length: 4.78,
    width: 2.12,
    bodyHeight: 0.96,
    wheelRadius: 0.44,
    wheelBase: 2.9,
    wheelTrack: 1.96,
    defaultColor: '#1F242C',
    hasDefaultSpoiler: false,
  },
  {
    id: 'pickup',
    archetype: 'pickup',
    dealershipId: 'offroad',
    name: 'Dune Runner',
    category: '4x4 Off-Road',
    price: 3100,
    baseSpeed: 45,
    baseAccel: 18,
    baseGrip: 7.1,
    length: 5.1,
    width: 2.14,
    bodyHeight: 0.88,
    wheelRadius: 0.46,
    wheelBase: 3.16,
    wheelTrack: 1.98,
    defaultColor: '#8A5A3C',
    hasDefaultSpoiler: false,
  },
  {
    id: 'gt',
    archetype: 'gt',
    dealershipId: 'exotic',
    name: 'Vortex GT',
    category: 'Hypercar',
    price: 4500,
    baseSpeed: 62,
    baseAccel: 26,
    baseGrip: 8.8,
    length: 4.62,
    width: 2.1,
    bodyHeight: 0.58,
    wheelRadius: 0.37,
    wheelBase: 2.78,
    wheelTrack: 1.94,
    defaultColor: '#EA580C',
    hasDefaultSpoiler: true,
  },
  {
    id: 'spyder',
    archetype: 'spyder',
    dealershipId: 'exotic',
    name: 'Solaris V12',
    category: 'Open Roadster',
    price: 7500,
    baseSpeed: 66,
    baseAccel: 28,
    baseGrip: 9.0,
    length: 4.56,
    width: 2.12,
    bodyHeight: 0.56,
    wheelRadius: 0.37,
    wheelBase: 2.72,
    wheelTrack: 1.96,
    defaultColor: '#EAB308',
    hasDefaultSpoiler: true,
  },
];

export function getCarSpec(id: CarId): CarSpec {
  return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
}

export function getDealership(id: DealershipId): DealershipDef {
  return DEALERSHIPS.find((d) => d.id === id) ?? DEALERSHIPS[0];
}

export function getDefaultTuning(id: CarId): CarTuning {
  const spec = getCarSpec(id);
  return {
    paintHex: spec.defaultColor,
    wheelHex:
      id === 'gt' || id === 'spyder'
        ? '#1E242B'
        : id === 'sedan' || id === 'kuro'
        ? '#B48342'
        : '#CBD5E1',
    tintOpacity: id === 'spyder' ? 0.42 : 0.56,
    spoiler: spec.hasDefaultSpoiler,
    rideHeight: id === 'suv' || id === 'pickup' ? 0.14 : id === 'gt' || id === 'spyder' ? -0.06 : 0,
    camberDeg: id === 'sedan' || id === 'kuro' ? 4 : 0,
    engineStage: 0,
    underglowHex: null,
  };
}

export function isOnHorizonIsland(x: number, z: number): boolean {
  return Math.hypot(x - ISLAND_CENTER_X, z) <= ISLAND_RADIUS;
}

export function isOnOceanCauseway(x: number, z: number): boolean {
  // Coastal Pier (668..964) + Trans-Oceanic 45 km Mega Bridge (940..44600)
  if (x >= 668 && x <= ISLAND_CENTER_X + 60 && Math.abs(z) <= 13.5) return true;
  if (x >= 938 && x <= 964 && Math.abs(z) <= 17.5) return true;
  if (isOnHorizonIsland(x, z)) return true;
  return false;
}

export function isNearHighwayFuel(x: number, z: number): boolean {
  // North/South highway rest stops every 5 km
  if (Math.abs(x) < 42 && Math.abs(z) >= 4800 && Math.abs(z) <= 45000) {
    const rem = Math.abs(z) % HIGHWAY_OUTPOST_INTERVAL;
    if (rem < 55 || rem > HIGHWAY_OUTPOST_INTERVAL - 55) return true;
  }
  // West highway & East bridge rest stops every 5 km
  if (Math.abs(z) < 42 && x <= -4800 && x >= -45000) {
    const rem = Math.abs(x) % HIGHWAY_OUTPOST_INTERVAL;
    if (rem < 55 || rem > HIGHWAY_OUTPOST_INTERVAL - 55) return true;
  }
  // East ocean bridge service bays every 10 km + Horizon Island fuel
  if (Math.abs(z) < 42 && x >= 9800 && x <= 44800) {
    const rem = x % 10000;
    if (rem < 55 || rem > 9945) return true;
  }
  if (Math.hypot(x - ISLAND_CENTER_X, z) < 160) return true;
  for (const c of OUTER_CITIES) {
    if (Math.hypot(x - c.fuelPos.x, z - c.fuelPos.z) < 42) return true;
  }
  return false;
}

export function getBiomeAt(x: number, z: number): { id: BiomeId; label: string } {
  const distKm = Math.hypot(x, z) / 1000;

  for (const c of OUTER_CITIES) {
    if (Math.hypot(x - c.x, z - c.z) <= c.radius) {
      const biomeId: BiomeId =
        c.id === 'northport'
          ? 'mountain'
          : c.id === 'mirage'
          ? 'desert'
          : c.id === 'mesavista'
          ? 'badlands'
          : 'island';
      return { id: biomeId, label: `${c.name} · ${c.subtitle}` };
    }
  }

  if (isOnHorizonIsland(x, z)) return { id: 'island', label: 'Horizon Island · 45 km E' };
  if (x > 965 && Math.abs(z) < 28) {
    return { id: 'oceanbridge', label: `Ocean Mega Bridge · ${(x / 1000).toFixed(1)} km E` };
  }

  // Beyond the core 1.2 km metro: massive 90 km highway biomes
  if (Math.abs(x) > 1050 || Math.abs(z) > 1050) {
    if (x > 745) return { id: 'coastal', label: `Pacific Coast · ${distKm.toFixed(1)} km` };
    if (z < -1050) {
      return z < -18000
        ? { id: 'alpine', label: `Glacier Highway · ${Math.abs(z / 1000).toFixed(1)} km N` }
        : { id: 'mountain', label: `Alpine Pass · ${Math.abs(z / 1000).toFixed(1)} km N` };
    }
    if (z > 1050) {
      return z > 18000
        ? { id: 'saltflats', label: `Grand Salt Flats · ${(z / 1000).toFixed(1)} km S` }
        : { id: 'desert', label: `Red Rock Canyon · ${(z / 1000).toFixed(1)} km S` };
    }
    if (x < -1050) {
      return { id: 'badlands', label: `Sunset Badlands · ${Math.abs(x / 1000).toFixed(1)} km W` };
    }
    return { id: 'highway', label: `Grand Highway · ${distKm.toFixed(1)} km` };
  }

  // Core CPM 2 metro region
  if (x > 690) return { id: 'coastal', label: 'Coastal Beach' };
  if (x > 160 && z > 200 && z < 600) return { id: 'circuit', label: 'Race Circuit' };
  if (z > 235 && x <= 160) return { id: 'desert', label: 'Red Rock Desert' };
  if (x < -280 && z < -220) return { id: 'mountain', label: 'Mountain Pass' };
  if (Math.abs(x) < 260 && z < -220 && z > -580) return { id: 'euro', label: 'Euro Boulevard' };
  if (Math.abs(x) <= 220 && Math.abs(z) <= 220) return { id: 'downtown', label: 'Downtown City' };
  if (Math.abs(Math.abs(x) - RING_ROAD) < 35 || Math.abs(Math.abs(z) - RING_ROAD) < 35) {
    return { id: 'highway', label: 'Ring Highway' };
  }
  if (x > 460 && z < 200) return { id: 'coastal', label: 'Coastal Boulevard' };
  return { id: 'highway', label: 'Grand Highway' };
}

export function isOnRoad(x: number, z: number): boolean {
  const half = ROAD_WIDTH * 0.5 + 1.2;
  for (const r of CITY_ROADS) {
    if (Math.abs(x - r) <= half && Math.abs(z) <= 187) return true;
    if (Math.abs(z - r) <= half && Math.abs(x) <= 187) return true;
  }
  // 90 km Trans-Continental Highways
  if (Math.abs(x) <= HIGHWAY_WIDTH * 0.5 + 2 && Math.abs(z) <= WORLD_HALF_SIZE) return true;
  if (Math.abs(z) <= HIGHWAY_WIDTH * 0.5 + 2 && Math.abs(x) <= WORLD_HALF_SIZE) return true;
  // Ring highway loop at +-640
  if (Math.abs(Math.abs(x) - RING_ROAD) <= HIGHWAY_WIDTH * 0.5 + 2 && Math.abs(z) <= RING_ROAD + 16) return true;
  if (Math.abs(Math.abs(z) - RING_ROAD) <= HIGHWAY_WIDTH * 0.5 + 2 && Math.abs(x) <= RING_ROAD + 16) return true;
  const rd = Math.hypot(x - ROUNDABOUT_POS.x, z - ROUNDABOUT_POS.z);
  if (rd >= 28 && rd <= 54) return true;
  const cdx = (x - CIRCUIT_CENTER.x) / 165;
  const cdz = (z - CIRCUIT_CENTER.z) / 128;
  const cDist = Math.hypot(cdx, cdz);
  if (cDist >= 0.78 && cDist <= 1.06) return true;
  for (const d of DEALERSHIPS) {
    if (Math.abs(x - d.x) < 38 && Math.abs(z - d.z) < 32) return true;
  }
  // Paved avenues & plazas inside all 4 outer cities (trimmed flush to ±179)
  for (const c of OUTER_CITIES) {
    const dx = Math.abs(x - c.x);
    const dz = Math.abs(z - c.z);
    if (c.axis === 'island') {
      const dist = Math.hypot(dx, dz);
      if (dist >= 78 && dist <= 106) return true;
    } else if (dx <= 179 && dz <= 179) {
      if (c.axis === 'ns') {
        if (Math.abs(dx - 88) <= 9 || Math.abs(dx - 172) <= 9) return true;
        if (dz <= 9 || Math.abs(dz - 96) <= 9 || Math.abs(dz - 172) <= 9) return true;
      } else {
        if (Math.abs(dz - 88) <= 9 || Math.abs(dz - 172) <= 9) return true;
        if (dx <= 9 || Math.abs(dx - 96) <= 9 || Math.abs(dx - 172) <= 9) return true;
      }
      if (dx <= 58 && dz <= 58) return true;
    }
  }
  return false;
}

/**
 * Smooth multi-biome 90 km x 90 km height field matching flat expressways,
 * Horizon Island, coastal ocean shelf, snowy northern Alps, southern Salt Flats,
 * and western Red Rock badlands.
 */
export function outerGroundHeightAt(x: number, z: number): number {
  // Distant Horizon Island at x = +44.6 km
  const islDist = Math.hypot(x - ISLAND_CENTER_X, z);
  if (islDist < ISLAND_RADIUS + 260) {
    const t = Math.min(1, Math.max(0, (ISLAND_RADIUS + 220 - islDist) / 220));
    const s = t * t * (3 - 2 * t);
    return THREE_LERP(-5.0, 0.0, s);
  }

  // East of coastline drops cleanly under the ocean
  if (x > 745) {
    const beachBlend = Math.min(1, (x - 745) / 140);
    const smoothBeach = beachBlend * beachBlend * (3 - 2 * beachBlend);
    const dune = Math.sin(z * 0.015) * 0.55;
    return THREE_LERP(0, -4.8 + dune, smoothBeach);
  }

  // Always keep core city, dealerships, circuit, and ALL 90 km highways flat at y = 0
  if (isInFlatCorridor(x, z)) return 0;

  let h = 0;

  // Vast outer 90 km biome terrain away from highway corridors
  const distFromNS = Math.abs(x);
  const distFromEW = Math.abs(z);
  const ringDist = Math.max(Math.abs(x), Math.abs(z));

  if (ringDist > 710) {
    const hwyClear = Math.min(
      Math.max(0, (distFromNS - 52) / 140),
      Math.max(0, (distFromEW - 52) / 140)
    );
    const blend = Math.min(1, (ringDist - 710) / 220) * Math.min(1, hwyClear);
    const s = blend * blend * (3 - 2 * blend);

    // North: towering Alpine peaks & glacier ridges
    if (z < -700) {
      const northScale = Math.min(1.65, 1 + Math.max(0, (-z - 12000) / 30000));
      const alpine =
        Math.sin(x * 0.0042) * Math.cos(z * 0.0038) * 62 +
        Math.sin(x * 0.0019 + z * 0.0023) * 78 +
        68;
      h = Math.max(h, Math.max(0, alpine * northScale * s));
    } else if (z > 16000) {
      // Far South: dramatic flat Grand Salt Flats ringed by distant rim mountains
      const flatMesa = Math.sin(x * 0.0022) * Math.cos(z * 0.002) * 28 + 18;
      const flatClear = Math.min(1, Math.max(0, (distFromNS - 450) / 420));
      h = Math.max(h, Math.max(0, flatMesa * flatClear * s));
    } else {
      const ridges =
        Math.sin(x * 0.0058) * Math.cos(z * 0.0052) * 44 +
        Math.sin(x * 0.0028 + z * 0.0035) * 52 +
        42;
      h = Math.max(h, Math.max(0, ridges * s));
    }
  }

  // Core-metro Mountain Pass rolling hills
  if (x < -250 && z < -250 && x > -620 && z > -620) {
    const edge = Math.min(
      Math.max(0, (-250 - x) / 110),
      Math.max(0, (-250 - z) / 110),
      Math.max(0, (x - (-580)) / 90),
      Math.max(0, (z - (-580)) / 90)
    );
    const mBlend = Math.min(1, edge);
    const ms = mBlend * mBlend * (3 - 2 * mBlend);
    const peak = 18 + Math.sin(x * 0.022) * Math.cos(z * 0.019) * 14;
    h = Math.max(h, peak * ms);
  }

  // Core-metro Southwest Red Rock Desert dunes
  if (x < -240 && z > 180 && z < 560 && x > -590) {
    const edge = Math.min(
      Math.max(0, (-240 - x) / 90),
      Math.max(0, (z - 180) / 90),
      Math.max(0, (560 - z) / 90),
      Math.max(0, (x - (-590)) / 90)
    );
    const dBlend = Math.min(1, edge);
    const ds = dBlend * dBlend * (3 - 2 * dBlend);
    const dune = 5 + Math.sin(x * 0.026 + z * 0.018) * 6.5;
    h = Math.max(h, dune * ds);
  }

  return Math.max(0, h);
}

function isInFlatCorridor(x: number, z: number): boolean {
  if (Math.abs(x) <= 230 && Math.abs(z) <= 230) return true;
  // Entire 90 km North-South & West-East highway corridors stay dead-flat at y = 0
  if (Math.abs(x) <= 50 && Math.abs(z) <= WORLD_HALF_SIZE + 500) return true;
  if (Math.abs(z) <= 50 && x >= -WORLD_HALF_SIZE - 500 && x <= 750) return true;
  if (Math.abs(Math.abs(x) - RING_ROAD) <= 44 && Math.abs(z) <= 710) return true;
  if (Math.abs(Math.abs(z) - RING_ROAD) <= 44 && Math.abs(x) <= 710) return true;
  if (Math.hypot(x - ROUNDABOUT_POS.x, z - ROUNDABOUT_POS.z) <= 95) return true;
  if (x > 130 && x < 620 && z > 200 && z < 600) return true;
  if (x > 640 && x <= 750) return true; // Keep entire 90 km Pacific shoreline flat before beach drop
  for (const d of DEALERSHIPS) {
    if (Math.abs(x - d.x) < 64 && Math.abs(z - d.z) < 58) return true;
  }
  for (const g of GAS_STATIONS) {
    if (Math.abs(x - g.x) < 42 && Math.abs(z - g.z) < 38) return true;
  }
  for (const c of OUTER_CITIES) {
    if (Math.abs(x - c.x) <= c.radius + 70 && Math.abs(z - c.z) <= c.radius + 70) return true;
  }
  if (Math.abs(x - FERRIS_PARK_POS.x) < 75 && Math.abs(z - FERRIS_PARK_POS.z) < 75) return true;
  if (Math.abs(x - DESERT_JUMP_POS.x) < 60 && Math.abs(z - DESERT_JUMP_POS.z) < 60) return true;
  if (Math.abs(x) < 220 && z < -220 && z > -580) return true;
  return false;
}

function THREE_LERP(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
