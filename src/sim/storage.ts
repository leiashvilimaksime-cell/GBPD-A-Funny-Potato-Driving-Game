import { getDefaultTuning } from './config';
import { CarId, SaveData } from './types';

const STORAGE_KEY = 'openworld-carsim-v2';
const LEGACY_KEY = 'openworld-carsim-v1';

const ALL_CARS: CarId[] = ['coupe', 'urban', 'sedan', 'kuro', 'suv', 'pickup', 'gt', 'spyder'];

function buildDefaultTuningMap(): Record<CarId, SaveData['tuningByCar'][CarId]> {
  return {
    coupe: getDefaultTuning('coupe'),
    urban: getDefaultTuning('urban'),
    sedan: getDefaultTuning('sedan'),
    kuro: getDefaultTuning('kuro'),
    suv: getDefaultTuning('suv'),
    pickup: getDefaultTuning('pickup'),
    gt: getDefaultTuning('gt'),
    spyder: getDefaultTuning('spyder'),
  };
}

const DEFAULT_SAVE: SaveData = {
  cash: 4500, // Generous starting funds so players can visit dealerships & buy right away
  odometerKm: 0,
  ownedCars: ['coupe'],
  activeCarId: 'coupe',
  tuningByCar: buildDefaultTuningMap(),
  timeOfDay: 'day',
  driveMode: 'grip',
  graphicsQuality: 'realistic',
  muted: false,
  playerName: `Driver ${Math.floor(100 + Math.random() * 900)}`,
};

export function loadSave(): SaveData {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const owned =
      Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0
        ? (parsed.ownedCars.filter((id) => ALL_CARS.includes(id as CarId)) as CarId[])
        : (['coupe'] as CarId[]);
    if (!owned.includes('coupe')) owned.unshift('coupe');

    const tuningByCar = buildDefaultTuningMap();
    for (const id of ALL_CARS) {
      if (parsed.tuningByCar?.[id]) {
        tuningByCar[id] = { ...getDefaultTuning(id), ...parsed.tuningByCar[id] };
      }
    }

    const activeCarId: CarId = owned.includes(parsed.activeCarId as CarId)
      ? (parsed.activeCarId as CarId)
      : 'coupe';

    return {
      cash: typeof parsed.cash === 'number' ? parsed.cash : DEFAULT_SAVE.cash,
      odometerKm: typeof parsed.odometerKm === 'number' ? parsed.odometerKm : 0,
      ownedCars: owned,
      activeCarId,
      tuningByCar,
      timeOfDay: parsed.timeOfDay ?? 'day',
      driveMode: parsed.driveMode ?? 'grip',
      graphicsQuality: parsed.graphicsQuality ?? 'realistic',
      muted: Boolean(parsed.muted),
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 16)
          : DEFAULT_SAVE.playerName,
    };
  } catch {
    return cloneDefault();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

function cloneDefault(): SaveData {
  return {
    ...DEFAULT_SAVE,
    ownedCars: [...DEFAULT_SAVE.ownedCars],
    tuningByCar: buildDefaultTuningMap(),
  };
}
