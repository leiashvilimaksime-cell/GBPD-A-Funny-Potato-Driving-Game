import { Fuel, Zap } from 'lucide-react';

interface SpeedometerProps {
  speedKmh: number;
  rpm: number;
  gear: string;
  fuel: number;
  nitro: number;
  nitroActive: boolean;
  driftScore: number;
  driftActive: boolean;
  engineOn: boolean;
}

export function Speedometer({
  speedKmh,
  rpm,
  gear,
  fuel,
  nitro,
  nitroActive,
  driftScore,
  driftActive,
  engineOn,
}: SpeedometerProps) {
  const rpmPct = Math.round(rpm * 100);
  const rpmColor = nitroActive ? '#38bdf8' : rpm > 0.84 ? '#ef4444' : rpm > 0.65 ? '#f59e0b' : '#22d3ee';

  return (
    <div className="flex flex-col items-end gap-2">
      {driftScore > 0 && (
        <div
          className={`hud-panel px-6 py-1.5 font-display text-sm font-bold tabular-nums ${
            driftActive ? 'text-amber-400 border-amber-400/70' : 'text-slate-200'
          }`}
        >
          DRIFT {driftScore.toLocaleString()}
        </div>
      )}

      <div className="hud-panel px-7 py-3 shadow-xl min-w-[204px]">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-display text-4xl font-bold leading-none text-white tabular-nums">
              {speedKmh}
            </div>
            <div className="text-[11px] font-semibold tracking-wider text-slate-400 mt-1">
              KM/H · {engineOn ? 'ON' : 'OFF'}
            </div>
          </div>
          <div className="flex flex-col items-center">
            <div className="acute-bar w-11 h-10 bg-amber-500/20 border border-amber-400/70 flex items-center justify-center font-display text-2xl font-bold text-amber-400 tabular-nums">
              <span className="skew-x-[24deg]">{gear}</span>
            </div>
            <span className="text-[10px] font-semibold text-slate-400 mt-0.5">GEAR</span>
          </div>
        </div>

        {/* RPM bar */}
        <div className="acute-bar mt-2.5 h-2 w-full bg-white/10 overflow-hidden">
          <div
            className="h-full transition-all duration-75"
            style={{ width: `${rpmPct}%`, backgroundColor: rpmColor }}
          />
        </div>

        {/* NOS / Nitro bar */}
        <div className="mt-2 flex items-center gap-2">
          <Zap className={`w-3.5 h-3.5 shrink-0 ${nitroActive ? 'text-sky-300' : 'text-sky-400'}`} />
          <div className="acute-bar flex-1 h-2 bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.round(nitro)}%`,
                backgroundColor: nitroActive ? '#7dd3fc' : '#0ea5e9',
              }}
            />
          </div>
          <span className="text-[10px] font-semibold text-sky-300 tabular-nums w-7 text-right">
            {Math.round(nitro)}%
          </span>
        </div>

        {/* Fuel bar */}
        <div className="mt-1.5 flex items-center gap-2">
          <Fuel className={`w-3.5 h-3.5 shrink-0 ${fuel < 20 ? 'text-red-400' : 'text-slate-400'}`} />
          <div className="acute-bar flex-1 h-2 bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${Math.round(fuel)}%`,
                backgroundColor: fuel < 20 ? '#ef4444' : '#10b981',
              }}
            />
          </div>
          <span className="text-[10px] font-semibold text-slate-300 tabular-nums w-7 text-right">
            {Math.round(fuel)}%
          </span>
        </div>
      </div>
    </div>
  );
}
