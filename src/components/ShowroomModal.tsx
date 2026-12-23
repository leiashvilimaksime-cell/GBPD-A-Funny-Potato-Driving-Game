import { Check, Gauge, Lock, X, Zap } from 'lucide-react';
import { getCarSpec, getDealership } from '../sim/config';
import { CarId, DealershipId } from '../sim/types';

interface ShowroomModalProps {
  carId: CarId;
  dealershipId: DealershipId;
  cash: number;
  owned: boolean;
  isCurrent: boolean;
  onBuyOrDrive: (carId: CarId) => void;
  onClose: () => void;
}

export function ShowroomModal({
  carId,
  dealershipId,
  cash,
  owned,
  isCurrent,
  onBuyOrDrive,
  onClose,
}: ShowroomModalProps) {
  const spec = getCarSpec(carId);
  const dealer = getDealership(dealershipId);
  const canAfford = owned || cash >= spec.price;
  const shortfall = Math.max(0, spec.price - cash);

  const speedPct = Math.min(100, Math.round((spec.baseSpeed / 70) * 100));
  const accelPct = Math.min(100, Math.round((spec.baseAccel / 30) * 100));
  const gripPct = Math.min(100, Math.round((spec.baseGrip / 9.5) * 100));

  return (
    <div
      className="hud-panel hud-modal fixed left-1/2 -translate-x-1/2 bottom-24 z-30 w-[min(410px,94vw)] px-8 py-4 shadow-2xl"
      role="dialog"
      aria-label={`${spec.name} showroom card`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            {dealer.name}
          </div>
          <h3 className="font-display font-bold text-xl text-white leading-tight mt-0.5 flex items-center gap-2">
            <span
              className="inline-block w-3.5 h-3.5 rounded-none border border-white/40 shrink-0"
              style={{ backgroundColor: spec.defaultColor }}
            />
            {spec.name}
          </h3>
          <div className="text-xs text-slate-400 mt-0.5">{spec.category}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close showroom card"
          className="sim-btn w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Stat Bars */}
      <div className="mt-4 space-y-2.5">
        <StatRow icon={<Gauge className="w-3.5 h-3.5 text-amber-400" />} label="Top Speed" value={`${Math.round(spec.baseSpeed * 3.6)} km/h`} pct={speedPct} barClass="bg-amber-400" />
        <StatRow icon={<Zap className="w-3.5 h-3.5 text-sky-400" />} label="Acceleration" value={`${Math.round(spec.baseAccel * 10) / 10}`} pct={accelPct} barClass="bg-sky-400" />
        <StatRow icon={<Check className="w-3.5 h-3.5 text-emerald-400" />} label="Grip & Control" value={`${Math.round(spec.baseGrip * 10) / 10}`} pct={gripPct} barClass="bg-emerald-400" />
      </div>

      {/* Price & Action */}
      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {owned ? 'Status' : 'Showroom Price'}
          </div>
          <div
            className={`font-display font-bold text-lg tabular-nums ${
              owned ? 'text-cyan-400' : canAfford ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {owned ? (isCurrent ? 'In Garage' : 'Owned') : `$${spec.price.toLocaleString()}`}
          </div>
        </div>

        <button
          type="button"
          disabled={!canAfford}
          onClick={() => onBuyOrDrive(carId)}
          className={`sim-btn px-5 py-2.5 rounded-xl font-display font-bold text-sm flex items-center gap-1.5 whitespace-nowrap ${
            owned
              ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
              : canAfford
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              : 'bg-white/10 text-slate-400 cursor-not-allowed'
          }`}
        >
          {!owned && !canAfford && <Lock className="w-3.5 h-3.5" />}
          {owned ? 'Drive Now' : canAfford ? 'Buy & Drive' : `Need $${shortfall.toLocaleString()}`}
        </button>
      </div>

      {!owned && !canAfford && (
        <p className="text-[11px] text-slate-400 mt-2">
          Earn cash from Optional Jobs or drifting around town to unlock this car.
        </p>
      )}
    </div>
  );
}

function StatRow({
  icon,
  label,
  value,
  pct,
  barClass,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  pct: number;
  barClass: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="flex items-center gap-1.5 text-slate-300 font-medium">
          {icon}
          {label}
        </span>
        <span className="font-display font-bold text-white tabular-nums">{value}</span>
      </div>
      <div className="acute-bar h-2 bg-white/10 overflow-hidden">
        <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
