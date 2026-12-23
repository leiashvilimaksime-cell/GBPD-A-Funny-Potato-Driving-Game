import { Check, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { CAR_SPECS, PAINT_PRESETS, UNDERGLOW_PRESETS, WHEEL_PRESETS } from '../sim/config';
import { CarId, CarTuning } from '../sim/types';

interface GaragePanelProps {
  cash: number;
  activeCarId: CarId;
  ownedCars: CarId[];
  tuning: CarTuning;
  onSelectOrBuyCar: (id: CarId) => void;
  onUpdateTuning: (patch: Partial<CarTuning>) => void;
  onClose: () => void;
}

export function GaragePanel({
  cash,
  activeCarId,
  ownedCars,
  tuning,
  onSelectOrBuyCar,
  onUpdateTuning,
  onClose,
}: GaragePanelProps) {
  const [tab, setTab] = useState<'cars' | 'visual' | 'stance' | 'engine'>('visual');

  return (
    <div
      className="hud-panel hud-modal fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-20 z-30 w-auto sm:w-[min(720px,95vw)] max-h-[60vh] overflow-y-auto px-8 py-4 shadow-2xl"
      role="dialog"
      aria-label="Garage and tuning"
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl">
          {(
            [
              ['cars', 'Cars'],
              ['visual', 'Paint & Wheels'],
              ['stance', 'Stance'],
              ['engine', 'Engine'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`sim-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-sm text-emerald-400 tabular-nums whitespace-nowrap">
            ${cash.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close garage"
            className="sim-btn w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {tab === 'cars' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
          {CAR_SPECS.map((car) => {
            const owned = ownedCars.includes(car.id);
            const active = car.id === activeCarId;
            const canAfford = cash >= car.price;
            return (
              <button
                key={car.id}
                type="button"
                onClick={() => onSelectOrBuyCar(car.id)}
                className={`sim-btn flex flex-col items-start p-3 rounded-xl border text-left ${
                  active
                    ? 'bg-amber-500/15 border-amber-400'
                    : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <span
                    className="w-5 h-5 rounded-none border border-white/40"
                    style={{ backgroundColor: car.defaultColor }}
                  />
                  {!owned && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                  {active && <Check className="w-4 h-4 text-amber-400" />}
                </div>
                <div className="font-display font-bold text-sm text-white whitespace-nowrap">
                  {car.name}
                </div>
                <div className="text-[11px] text-slate-400">{car.category}</div>
                <div
                  className={`mt-2 text-xs font-bold tabular-nums ${
                    owned ? 'text-cyan-400' : canAfford ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {active ? 'Selected' : owned ? 'Drive' : `$${car.price.toLocaleString()}`}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'visual' && (
        <div className="mt-3 space-y-4">
          <div>
            <div className="text-xs font-semibold text-slate-400 mb-2">Body Paint</div>
            <div className="flex flex-wrap gap-2">
              {PAINT_PRESETS.map((p) => {
                const active = tuning.paintHex.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={`${p.label} paint`}
                    onClick={() => onUpdateTuning({ paintHex: p.hex })}
                    className={`sim-btn w-9 h-9 rounded-xl flex items-center justify-center border-2 ${
                      active ? 'border-amber-400 scale-105' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: p.hex }}
                  >
                    {active && <Check className="w-4 h-4 text-white drop-shadow" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2">Wheel Finish</div>
              <div className="flex flex-wrap gap-2">
                {WHEEL_PRESETS.map((w) => {
                  const active = tuning.wheelHex.toLowerCase() === w.hex.toLowerCase();
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateTuning({ wheelHex: w.hex })}
                      className={`sim-btn px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2">Underglow</div>
              <div className="flex flex-wrap gap-2">
                {UNDERGLOW_PRESETS.map((u) => {
                  const active = tuning.underglowHex === u.hex;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onUpdateTuning({ underglowHex: u.hex })}
                      className={`sim-btn px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                        active
                          ? 'bg-white/20 border-white text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {u.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
            <div className="flex-1">
              <div className="flex justify-between text-xs font-semibold text-slate-400 mb-1.5">
                <span>Window Tint</span>
                <span className="tabular-nums text-white">{Math.round(tuning.tintOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.9}
                step={0.05}
                value={tuning.tintOpacity}
                onChange={(e) => onUpdateTuning({ tintOpacity: parseFloat(e.target.value) })}
                className="sim-slider"
              />
            </div>

            <button
              type="button"
              onClick={() => onUpdateTuning({ spoiler: !tuning.spoiler })}
              className={`sim-btn px-4 py-2 rounded-xl text-xs font-bold border whitespace-nowrap ${
                tuning.spoiler
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-white/5 text-slate-300 border-white/15'
              }`}
            >
              Rear Wing: {tuning.spoiler ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {tab === 'stance' && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-400 mb-2">
              <span>Suspension Height</span>
              <span className="tabular-nums text-white">
                {tuning.rideHeight >= 0 ? `+${Math.round(tuning.rideHeight * 100)} cm` : `${Math.round(tuning.rideHeight * 100)} cm`}
              </span>
            </div>
            <input
              type="range"
              min={-0.14}
              max={0.22}
              step={0.02}
              value={tuning.rideHeight}
              onChange={(e) => onUpdateTuning({ rideHeight: parseFloat(e.target.value) })}
              className="sim-slider"
            />
            <div className="flex justify-between text-[11px] text-slate-500 mt-1">
              <span>Slammed</span>
              <span>Off-Road</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-400 mb-2">
              <span>Wheel Camber</span>
              <span className="tabular-nums text-white">-{tuning.camberDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={tuning.camberDeg}
              onChange={(e) => onUpdateTuning({ camberDeg: parseInt(e.target.value, 10) })}
              className="sim-slider"
            />
            <div className="flex justify-between text-[11px] text-slate-500 mt-1">
              <span>Street 0°</span>
              <span>Stance -12°</span>
            </div>
          </div>
        </div>
      )}

      {tab === 'engine' && (
        <div className="mt-3">
          <div className="text-xs font-semibold text-slate-400 mb-2">Engine Performance Tune</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { stage: 0, label: 'Stock', desc: '100% power' },
              { stage: 1, label: 'Stage 1', desc: '+14% speed & pull' },
              { stage: 2, label: 'Stage 2', desc: '+28% speed & pull' },
              { stage: 3, label: 'Twin Turbo', desc: '+42% speed & pull' },
            ].map((item) => {
              const active = tuning.engineStage === item.stage;
              return (
                <button
                  key={item.stage}
                  type="button"
                  onClick={() => onUpdateTuning({ engineStage: item.stage })}
                  className={`sim-btn p-3 rounded-xl border text-left ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="font-display font-bold text-sm">{item.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
