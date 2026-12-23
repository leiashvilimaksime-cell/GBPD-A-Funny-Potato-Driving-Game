import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Flag,
  Footprints,
  Lightbulb,
  Megaphone,
  Menu,
  Power,
  Wrench,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HudSnapshot } from '../sim/types';

export type PhoneSteerStyle = 'wheel' | 'arrows';
export type ControlMode = 'auto' | 'pc' | 'mobile' | 'tablet';
export type TouchLayout = 'mobile' | 'tablet';

interface PhoneControlsProps {
  hud: HudSnapshot;
  layout: TouchLayout;
  steerStyle: PhoneSteerStyle;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onOpenGarage: () => void;
  onOpenMap: () => void;
  onTouchInput: (throttle: number, steer: number, handbrake: boolean, nitro: boolean) => void;
  onToggleWalk: () => void;
  onCycleCamera: () => void;
  onToggleEngine: () => void;
  onToggleHeadlights: () => void;
  onToggleSignal: (mode: 'left' | 'right' | 'hazard') => void;
  onHonk: () => void;
}

export function PhoneControls({
  hud,
  layout,
  steerStyle,
  menuOpen,
  onToggleMenu,
  onOpenGarage,
  onOpenMap,
  onTouchInput,
  onToggleWalk,
  onCycleCamera,
  onToggleEngine,
  onToggleHeadlights,
  onToggleSignal,
  onHonk,
}: PhoneControlsProps) {
  const isTablet = layout === 'tablet';

  // Independent multi-touch pointer sets so steering + gas + NOS + brake all work simultaneously
  const activeButtons = useRef<Record<'left' | 'right' | 'gas' | 'brk' | 'hb' | 'nos', Set<number>>>({
    left: new Set(),
    right: new Set(),
    gas: new Set(),
    brk: new Set(),
    hb: new Set(),
    nos: new Set(),
  });

  const wheelSteerRef = useRef(0);
  const wheelPointerIdRef = useRef<number | null>(null);
  const wheelCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wheelLastAngleRef = useRef(0);
  const wheelTotalAngleRef = useRef(0);
  const [wheelVisualDeg, setWheelVisualDeg] = useState(0);
  const [pressedState, setPressedState] = useState<Record<string, boolean>>({});

  const emitTouch = useCallback(() => {
    const b = activeButtons.current;
    const arrowSteer = (b.left.size > 0 ? 1 : 0) + (b.right.size > 0 ? -1 : 0);
    const steer = steerStyle === 'wheel' && !hud.onFoot ? wheelSteerRef.current : arrowSteer;
    const throttle = (b.gas.size > 0 ? 1 : 0) + (b.brk.size > 0 ? -1 : 0);
    const handbrake = b.hb.size > 0;
    const nitro = b.nos.size > 0;
    onTouchInput(throttle, steer, handbrake, nitro);
  }, [hud.onFoot, onTouchInput, steerStyle]);

  // Reset held inputs safely when unmounting or switching away from touch controls
  useEffect(() => {
    return () => {
      onTouchInput(0, 0, false, false);
    };
  }, [onTouchInput]);

  const setKeyPressed = (key: keyof typeof activeButtons.current, down: boolean) => {
    setPressedState((prev) => (prev[key] === down ? prev : { ...prev, [key]: down }));
  };

  const makeBtnHandlers = (key: keyof typeof activeButtons.current) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activeButtons.current[key].add(e.pointerId);
      setKeyPressed(key, true);
      emitTouch();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      activeButtons.current[key].delete(e.pointerId);
      if (activeButtons.current[key].size === 0) setKeyPressed(key, false);
      emitTouch();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activeButtons.current[key].delete(e.pointerId);
      if (activeButtons.current[key].size === 0) setKeyPressed(key, false);
      emitTouch();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activeButtons.current[key].delete(e.pointerId);
      if (activeButtons.current[key].size === 0) setKeyPressed(key, false);
      emitTouch();
    },
  });

  // Smooth spring return to center when steering wheel is released
  useEffect(() => {
    if (steerStyle !== 'wheel' || hud.onFoot) return;
    let raf = 0;
    const springBack = () => {
      if (wheelPointerIdRef.current === null && Math.abs(wheelSteerRef.current) > 0.004) {
        wheelSteerRef.current *= 0.78;
        if (Math.abs(wheelSteerRef.current) < 0.01) wheelSteerRef.current = 0;
        setWheelVisualDeg(-wheelSteerRef.current * 120);
        emitTouch();
      }
      raf = requestAnimationFrame(springBack);
    };
    raf = requestAnimationFrame(springBack);
    return () => cancelAnimationFrame(raf);
  }, [emitTouch, hud.onFoot, steerStyle]);

  // Steering wheel multi-touch drag handlers
  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    wheelCenterRef.current = { x: cx, y: cy };
    const startAng = Math.atan2(e.clientY - cy, e.clientX - cx);
    wheelLastAngleRef.current = startAng;
    wheelTotalAngleRef.current = -wheelSteerRef.current * ((120 * Math.PI) / 180);
    wheelPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const { x: cx, y: cy } = wheelCenterRef.current;
    const ang = Math.atan2(e.clientY - cy, e.clientX - cx);
    let delta = ang - wheelLastAngleRef.current;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    wheelLastAngleRef.current = ang;

    const maxRad = (120 * Math.PI) / 180;
    wheelTotalAngleRef.current = Math.max(-maxRad, Math.min(maxRad, wheelTotalAngleRef.current + delta));
    // Clockwise drag (+angle) steers RIGHT (-1); counter-clockwise drag (-angle) steers LEFT (+1)
    wheelSteerRef.current = Math.max(-1, Math.min(1, -wheelTotalAngleRef.current / maxRad));
    setWheelVisualDeg((wheelTotalAngleRef.current * 180) / Math.PI);
    emitTouch();
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    wheelPointerIdRef.current = null;
  };

  const btnBase =
    'sim-btn touch-none select-none flex items-center justify-center shadow-lg transition-transform active:scale-95';
  const wheelSize = isTablet ? 182 : 144;
  const topBtnSize = isTablet ? 'h-11 w-11' : 'h-10 w-10';
  const sigBtnSize = isTablet ? 'w-11 h-10' : 'w-10 h-9';

  return (
    <>
      {/* TOP BAR — Car Simulator 2 quick action buttons (scaled cleanly for Mobile vs Tablet) */}
      <div
        className={`fixed z-20 flex flex-wrap items-center gap-2 ${
          isTablet ? 'top-4 left-[220px] gap-2.5' : 'top-[58px] left-3.5'
        }`}
      >
        <button
          type="button"
          onClick={onToggleMenu}
          aria-label="Open menu"
          className={`${btnBase} hud-panel ${isTablet ? 'h-11 px-3.5 text-sm' : 'h-10 px-3 text-xs'} rounded-xl font-display font-bold gap-1.5 ${
            menuOpen ? 'bg-sky-500 text-slate-950 border-sky-300/60' : 'text-white'
          }`}
        >
          <Menu className="w-4 h-4" />
          Menu
        </button>

        {isTablet && (
          <>
            <button
              type="button"
              onClick={onOpenGarage}
              aria-label="Open garage"
              className={`${btnBase} hud-panel h-11 px-3 rounded-xl text-xs font-display font-bold text-amber-300 gap-1.5`}
            >
              <Wrench className="w-4 h-4" />
              Garage
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Open map"
              className={`${btnBase} hud-panel h-11 px-3 rounded-xl text-xs font-display font-bold text-emerald-300 gap-1.5`}
            >
              <Flag className="w-4 h-4" />
              Map
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onCycleCamera}
          aria-label="Switch camera"
          className={`${btnBase} hud-panel ${topBtnSize} rounded-xl text-slate-100`}
        >
          <Camera className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
        </button>

        <button
          type="button"
          onClick={onToggleWalk}
          aria-label="Walk or drive"
          className={`${btnBase} ${topBtnSize} rounded-xl ${
            hud.onFoot ? 'bg-amber-500 text-slate-950' : 'hud-panel text-slate-100'
          }`}
        >
          <Footprints className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
        </button>

        {!hud.onFoot && (
          <button
            type="button"
            onClick={onToggleEngine}
            aria-label="Engine start or stop"
            className={`${btnBase} ${topBtnSize} rounded-xl border ${
              hud.engineOn
                ? 'hud-panel border-emerald-400/50 text-emerald-300'
                : 'bg-red-600/85 border-red-300/60 text-white'
            }`}
          >
            <Power className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
          </button>
        )}
      </div>

      {/* SIGNALS, LIGHTS & HORN STRIP (positioned cleanly above steering controls) */}
      {!hud.onFoot && (
        <div
          className={`fixed z-20 flex items-center gap-1.5 ${
            isTablet ? 'bottom-[216px] left-6 gap-2' : 'bottom-[168px] left-3.5'
          }`}
        >
          <button
            type="button"
            onClick={() => onToggleSignal('left')}
            aria-label="Left turn signal"
            className={`${btnBase} ${sigBtnSize} rounded-xl ${
              hud.signalMode === 'left'
                ? 'bg-amber-500 text-slate-950'
                : 'hud-panel text-slate-200'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSignal('hazard')}
            aria-label="Hazard lights"
            className={`${btnBase} ${sigBtnSize} rounded-xl ${
              hud.signalMode === 'hazard'
                ? 'bg-red-500 text-white'
                : 'hud-panel text-slate-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSignal('right')}
            aria-label="Right turn signal"
            className={`${btnBase} ${sigBtnSize} rounded-xl ${
              hud.signalMode === 'right'
                ? 'bg-amber-500 text-slate-950'
                : 'hud-panel text-slate-200'
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleHeadlights}
            aria-label="Headlights"
            className={`${btnBase} ${sigBtnSize} rounded-xl ${
              hud.headlightsOn
                ? 'bg-amber-400 text-slate-950'
                : 'hud-panel text-slate-200'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onHonk}
            aria-label="Horn"
            className={`${btnBase} ${sigBtnSize} rounded-xl hud-panel text-slate-100 active:bg-amber-500 active:text-slate-950`}
          >
            <Megaphone className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* BOTTOM LEFT — Draggable Steering Wheel OR Arrow Buttons */}
      <div
        className={`pointer-events-none fixed inset-x-0 z-20 flex items-end justify-between ${
          isTablet ? 'bottom-6 px-6' : 'bottom-3.5 px-3.5'
        }`}
      >
        <div className="pointer-events-auto">
          {!hud.onFoot && steerStyle === 'wheel' ? (
            <div
              role="slider"
              aria-label="Steering wheel"
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={Math.round(-wheelSteerRef.current * 100)}
              onPointerDown={handleWheelDown}
              onPointerMove={handleWheelMove}
              onPointerUp={handleWheelUp}
              onPointerCancel={handleWheelUp}
              onLostPointerCapture={handleWheelUp}
              style={{ width: wheelSize, height: wheelSize }}
              className="touch-none select-none rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing"
            >
              <svg
                width={wheelSize}
                height={wheelSize}
                viewBox="0 0 148 148"
                style={{ transform: `rotate(${wheelVisualDeg}deg)` }}
                className="drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
              >
                <circle cx="74" cy="74" r="64" fill="none" stroke="rgba(15,23,42,0.58)" strokeWidth="22" />
                <circle cx="74" cy="74" r="64" fill="none" stroke="#1e293b" strokeWidth="16" />
                <circle cx="74" cy="74" r="64" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
                <circle cx="74" cy="74" r="56" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                <rect x="70" y="2" width="8" height="16" rx="2" fill="#ef4444" />
                <path d="M20 78 L58 74 L58 84 L22 90 Z" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
                <path d="M128 78 L90 74 L90 84 L126 90 Z" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
                <path d="M65 89 L83 89 L80 132 L68 132 Z" fill="#334155" stroke="#94a3b8" strokeWidth="0.9" />
                <circle cx="74" cy="74" r="22" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
                <circle cx="74" cy="74" r="15" fill="none" stroke="#f59e0b" strokeWidth="1.6" />
                <text
                  x="74"
                  y="78"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  letterSpacing="0.5"
                  fill="#f8fafc"
                  fontFamily="sans-serif"
                >
                  GBPD
                </text>
              </svg>
            </div>
          ) : (
            <div className={`flex items-center pb-2 ${isTablet ? 'gap-4' : 'gap-2.5'}`}>
              <button
                type="button"
                aria-label="Steer left"
                {...makeBtnHandlers('left')}
                className={`${btnBase} hud-panel ${
                  isTablet ? 'w-[88px] h-[88px]' : 'w-[70px] h-[70px]'
                } rounded-2xl text-white active:bg-amber-500 active:text-slate-950`}
              >
                <ChevronLeft className={isTablet ? 'w-11 h-11' : 'w-9 h-9'} />
              </button>
              <button
                type="button"
                aria-label="Steer right"
                {...makeBtnHandlers('right')}
                className={`${btnBase} hud-panel ${
                  isTablet ? 'w-[88px] h-[88px]' : 'w-[70px] h-[70px]'
                } rounded-2xl text-white active:bg-amber-500 active:text-slate-950`}
              >
                <ChevronRight className={isTablet ? 'w-11 h-11' : 'w-9 h-9'} />
              </button>
            </div>
          )}
        </div>

        {/* BOTTOM RIGHT — Metallic Ribbed Pedals + Handbrake & NOS */}
        {!hud.onFoot ? (
          <div className={`pointer-events-auto flex items-end ${isTablet ? 'gap-4' : 'gap-2.5'}`}>
            {/* Stacked NOS + P Handbrake */}
            <div className={`flex flex-col pb-1 ${isTablet ? 'gap-3' : 'gap-2'}`}>
              <button
                type="button"
                aria-label="Nitro boost"
                {...makeBtnHandlers('nos')}
                className={`${btnBase} ${
                  isTablet ? 'w-16 h-16 text-xs' : 'w-[54px] h-[54px] text-[10px]'
                } rounded-none border-2 font-display font-bold flex-col gap-0.5 ${
                  pressedState.nos
                    ? 'bg-sky-400 border-white text-slate-950 scale-95'
                    : 'bg-sky-500/80 border-sky-200/70 text-slate-950'
                }`}
              >
                <Zap className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
                NOS
              </button>
              <button
                type="button"
                aria-label="Handbrake"
                {...makeBtnHandlers('hb')}
                className={`${btnBase} ${
                  isTablet ? 'w-16 h-16 text-xl' : 'w-[54px] h-[54px] text-lg'
                } rounded-none border-2 font-display font-bold ${
                  pressedState.hb
                    ? 'bg-amber-500 border-white text-slate-950 scale-95'
                    : 'hud-panel border-amber-400/70 text-amber-400'
                }`}
              >
                P
              </button>
            </div>

            {/* Wide Ribbed Brake Pedal */}
            <button
              type="button"
              aria-label="Brake or reverse"
              {...makeBtnHandlers('brk')}
              className={`acute-pedal touch-none select-none relative ${
                isTablet ? 'w-[92px] h-[112px] py-3.5' : 'w-[74px] h-[92px] py-2.5'
              } border-2 flex flex-col items-center justify-between shadow-2xl transition-transform ${
                pressedState.brk
                  ? 'bg-gradient-to-b from-red-500/90 to-red-800/95 border-red-300'
                  : 'bg-gradient-to-b from-slate-600/90 via-slate-700/90 to-slate-900/95 border-slate-300/60'
              }`}
            >
              <span className={`${isTablet ? 'w-14' : 'w-10'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'w-14' : 'w-10'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'text-xs' : 'text-[11px]'} font-display font-bold tracking-wider text-white/95`}>
                BRK
              </span>
              <span className={`${isTablet ? 'w-14' : 'w-10'} h-1.5 rounded-none bg-slate-950/65`} />
            </button>

            {/* Tall Ribbed Gas Pedal */}
            <button
              type="button"
              aria-label="Gas pedal"
              {...makeBtnHandlers('gas')}
              className={`acute-pedal touch-none select-none relative ${
                isTablet ? 'w-[82px] h-[170px] py-4' : 'w-[66px] h-[138px] py-3'
              } border-2 flex flex-col items-center justify-between shadow-2xl transition-transform ${
                pressedState.gas
                  ? 'bg-gradient-to-b from-emerald-500/90 to-emerald-800/95 border-emerald-200'
                  : 'bg-gradient-to-b from-slate-500/90 via-slate-700/90 to-slate-900/95 border-slate-300/70'
              }`}
            >
              <span className={`${isTablet ? 'w-11' : 'w-9'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'w-11' : 'w-9'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'w-11' : 'w-9'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'text-sm' : 'text-xs'} font-display font-bold tracking-wider text-white`}>
                GAS
              </span>
              <span className={`${isTablet ? 'w-11' : 'w-9'} h-1.5 rounded-none bg-slate-950/65`} />
              <span className={`${isTablet ? 'w-11' : 'w-9'} h-1.5 rounded-none bg-slate-950/65`} />
            </button>
          </div>
        ) : (
          <div className={`pointer-events-auto flex items-end pb-2 ${isTablet ? 'gap-3.5' : 'gap-2.5'}`}>
            <button
              type="button"
              aria-label="Walk backward"
              {...makeBtnHandlers('brk')}
              className={`${btnBase} hud-panel ${
                isTablet ? 'w-20 h-20 text-sm' : 'w-16 h-16 text-xs'
              } rounded-2xl text-white font-display font-bold active:bg-white/25`}
            >
              BACK
            </button>
            <button
              type="button"
              aria-label="Walk forward"
              {...makeBtnHandlers('gas')}
              className={`${btnBase} bg-amber-500 active:bg-amber-300 ${
                isTablet ? 'w-24 h-24 text-base' : 'w-20 h-20 text-sm'
              } rounded-2xl text-slate-950 font-display font-bold`}
            >
              WALK
            </button>
          </div>
        )}
      </div>
    </>
  );
}
