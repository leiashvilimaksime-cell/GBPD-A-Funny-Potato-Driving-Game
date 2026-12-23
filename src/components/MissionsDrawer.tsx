import { Building2, Compass, MapPin, X } from 'lucide-react';
import { MissionState, MissionType, TeleportPlace } from '../sim/types';

interface MissionsDrawerProps {
  mission: MissionState;
  onStartMission: (type: MissionType) => void;
  onCancelMission: () => void;
  onTeleport: (place: TeleportPlace) => void;
  onClose: () => void;
}

const DEALERSHIP_SPOTS: { id: TeleportPlace; label: string; tag: string }[] = [
  { id: 'metro', label: 'Metro Motors', tag: 'Downtown' },
  { id: 'drift', label: 'Drift Auto', tag: 'Euro Blvd' },
  { id: 'offroad', label: 'Canyon 4x4', tag: 'Desert' },
  { id: 'exotic', label: 'Apex Exotic', tag: 'Coastal' },
];

const CITY_SPOTS: { id: TeleportPlace; label: string; tag: string }[] = [
  { id: 'northport', label: 'Northport', tag: 'Alpine · 12.5 km N' },
  { id: 'mirage', label: 'Mirage City', tag: 'Desert · 12.5 km S' },
  { id: 'mesavista', label: 'Mesa Vista', tag: 'Canyon · 12.5 km W' },
  { id: 'horizonbay', label: 'Horizon Bay', tag: 'Island · 45 km E' },
];

const BIOME_SPOTS: { id: TeleportPlace; label: string }[] = [
  { id: 'euro', label: 'Euro Arch' },
  { id: 'beach', label: 'Beach Pier' },
  { id: 'desert', label: 'Red Rock Desert' },
  { id: 'circuit', label: 'Race Circuit' },
  { id: 'gas', label: 'Gas Station' },
  { id: 'plaza', label: 'Parking Plaza' },
  { id: 'ramps', label: 'Stunt Park' },
  { id: 'alpineEnd', label: 'Alpine Peak (45 km N)' },
  { id: 'southEnd', label: 'Salt Flats (45 km S)' },
  { id: 'westEnd', label: 'Mesa Ridge (45 km W)' },
  { id: 'islandEnd', label: 'Horizon Island (45 km E)' },
];

const OPTIONAL_JOBS: {
  type: Exclude<MissionType, 'none'>;
  title: string;
  reward: string;
  desc: string;
}[] = [
  {
    type: 'parking',
    title: 'Parking Bay',
    reward: '$350',
    desc: 'Pull into the green bay at Parking Plaza and stop smoothly.',
  },
  {
    type: 'speedtrap',
    title: 'Speed Trap',
    reward: '$280',
    desc: 'Blast past the north avenue gate over 100 km/h.',
  },
  {
    type: 'checkpoints',
    title: 'City Loop',
    reward: '$500',
    desc: 'Cruise through 4 checkpoints at your own pace.',
  },
  {
    type: 'driftzone',
    title: 'Drift Target',
    reward: '$420',
    desc: 'Score 1,200 drift points anywhere on the map.',
  },
];

export function MissionsDrawer({
  mission,
  onStartMission,
  onCancelMission,
  onTeleport,
  onClose,
}: MissionsDrawerProps) {
  return (
    <div
      className="hud-panel hud-modal fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-20 z-30 w-auto sm:w-[min(700px,95vw)] max-h-[66vh] overflow-y-auto px-8 py-4 shadow-2xl"
      role="dialog"
      aria-label="Map teleport and optional jobs"
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <h3 className="font-display font-bold text-base text-white">World Map &amp; Optional Jobs</h3>
          <p className="text-xs text-slate-400">Free Roam never turns jobs on automatically</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close map drawer"
          className="sim-btn w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 4 Car Simulator 2 Walk-In Dealerships */}
      <div className="mt-3">
        <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-cyan-400" />
          Walk-In Dealerships
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DEALERSHIP_SPOTS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                onTeleport(d.id);
                onClose();
              }}
              className="sim-btn px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-left"
            >
              <div className="text-xs font-display font-bold text-white whitespace-nowrap truncate">
                {d.label}
              </div>
              <div className="text-[10px] text-cyan-300">{d.tag}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 4 Satellite Cities across the 90 km world */}
      <div className="mt-3.5">
        <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-sky-400" />
          Cities Across the Map
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CITY_SPOTS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onTeleport(c.id);
                onClose();
              }}
              className="sim-btn px-3 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/25 text-left"
            >
              <div className="text-xs font-display font-bold text-white whitespace-nowrap truncate">
                {c.label}
              </div>
              <div className="text-[10px] text-sky-300">{c.tag}</div>
            </button>
          ))}
        </div>
      </div>

      {/* CPM 2 Biomes & Landmarks */}
      <div className="mt-3.5">
        <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          Biomes &amp; Landmarks
        </div>
        <div className="flex flex-wrap gap-2">
          {BIOME_SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              onClick={() => {
                onTeleport(spot.id);
                onClose();
              }}
              className="sim-btn px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1 whitespace-nowrap"
            >
              <MapPin className="w-3 h-3 text-amber-400" />
              {spot.label}
            </button>
          ))}
        </div>
      </div>

      {/* Optional Jobs */}
      <div className="mt-4 pt-3 border-t border-white/10">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-semibold text-slate-400">Start an Optional Job</div>
          {mission.status === 'active' && (
            <button
              type="button"
              onClick={onCancelMission}
              className="sim-btn text-xs font-bold text-red-400 hover:text-red-300"
            >
              Cancel Current Job
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {OPTIONAL_JOBS.map((job) => {
            const active = mission.status === 'active' && mission.type === job.type;
            return (
              <button
                key={job.type}
                type="button"
                onClick={() => {
                  onStartMission(job.type);
                  onClose();
                }}
                className={`sim-btn p-3 rounded-xl border text-left ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400'
                    : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-white">{job.title}</span>
                  <span className="font-display text-xs font-bold text-emerald-400 tabular-nums">
                    {job.reward}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{job.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
