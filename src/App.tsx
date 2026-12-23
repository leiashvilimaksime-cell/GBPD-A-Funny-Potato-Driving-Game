import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Car,
  Flag,
  Footprints,
  Fuel,
  Lightbulb,
  Megaphone,
  Monitor,
  Moon,
  Power,
  RotateCcw,
  Smartphone,
  Sun,
  Sunset,
  Tablet,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GaragePanel } from './components/GaragePanel';
import { MiniMap } from './components/MiniMap';
import { MissionsDrawer } from './components/MissionsDrawer';
import { MultiplayerPanel } from './components/MultiplayerPanel';
import {
  ControlMode,
  PhoneControls,
  PhoneSteerStyle,
  TouchLayout,
} from './components/PhoneControls';
import { ShowroomModal } from './components/ShowroomModal';
import { Speedometer } from './components/Speedometer';
import { getCarSpec } from './sim/config';
import { ApexSimEngine } from './sim/engine';
import { loadSave, persistSave } from './sim/storage';
import {
  CarId,
  DealershipId,
  DriveMode,
  GraphicsQuality,
  HudSnapshot,
  SaveData,
} from './sim/types';

const CONTROLS_PREF_KEY = 'gbpd-controls-prefs';

function loadControlsPrefs(): { controlMode: ControlMode; steerStyle: PhoneSteerStyle } {
  try {
    const raw = localStorage.getItem(CONTROLS_PREF_KEY);
    if (!raw) return { controlMode: 'auto', steerStyle: 'wheel' };
    const parsed = JSON.parse(raw) as Partial<{ controlMode: ControlMode; steerStyle: PhoneSteerStyle }>;
    const validModes: ControlMode[] = ['auto', 'pc', 'mobile', 'tablet'];
    const controlMode: ControlMode = validModes.includes(parsed.controlMode as ControlMode)
      ? (parsed.controlMode as ControlMode)
      : 'auto';
    const steerStyle: PhoneSteerStyle = parsed.steerStyle === 'arrows' ? 'arrows' : 'wheel';
    return { controlMode, steerStyle };
  } catch {
    return { controlMode: 'auto', steerStyle: 'wheel' };
  }
}

function detectAutoLayout(): 'pc' | TouchLayout {
  if (typeof window === 'undefined') return 'pc';
  const hasFinePointer = window.matchMedia('(any-pointer: fine)').matches && window.matchMedia('(any-hover: hover)').matches;
  const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
  // On PC / Google Play Games on PC / touchscreen laptops with a real mouse, default to Keyboard (no touch buttons)
  if (hasFinePointer && !primaryCoarse) return 'pc';
  const isTouch =
    primaryCoarse ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  if (!isTouch) return 'pc';
  // Narrow screens get compact phone controls; wider touch screens get tablet controls
  return window.innerWidth >= 640 ? 'tablet' : 'mobile';
}

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
  'KeyM', 'KeyG', 'KeyB', 'KeyO', 'KeyF', 'KeyC', 'KeyL', 'KeyI', 'KeyR', 'KeyH', 'KeyE', 'Tab',
]);

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexSimEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSave());

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [openPanel, setOpenPanel] = useState<'none' | 'garage' | 'jobs' | 'menu' | 'online'>('none');
  const [autoLayout, setAutoLayout] = useState<'pc' | TouchLayout>(() => detectAutoLayout());
  const [controlMode, setControlMode] = useState<ControlMode>(() => loadControlsPrefs().controlMode);
  const [phoneSteerStyle, setPhoneSteerStyle] = useState<PhoneSteerStyle>(
    () => loadControlsPrefs().steerStyle
  );
  const [inspectedCar, setInspectedCar] = useState<{
    carId: CarId;
    dealershipId: DealershipId;
  } | null>(null);

  const activeLayout: 'pc' | TouchLayout = controlMode === 'auto' ? autoLayout : controlMode;
  const isTouchDevice = activeLayout !== 'pc';
  const touchLayout: TouchLayout = activeLayout === 'tablet' ? 'tablet' : 'mobile';

  const handleTouchInput = useCallback(
    (throttle: number, steer: number, handbrake: boolean, nitro: boolean) => {
      engineRef.current?.setTouchInput(throttle, steer, handbrake, nitro);
    },
    []
  );

  // Persist user's chosen controls mode and steering style
  useEffect(() => {
    try {
      localStorage.setItem(
        CONTROLS_PREF_KEY,
        JSON.stringify({ controlMode, steerStyle: phoneSteerStyle })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [controlMode, phoneSteerStyle]);

  // In Auto mode: switch cleanly to Keyboard on physical key press (great for Play Games on PC!)
  // and switch cleanly to Mobile/Tablet only on real finger touch input.
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => setAutoLayout(detectAutoLayout());
    const onKeyAuto = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (GAME_KEYS.has(e.code)) {
        setAutoLayout('pc');
      }
    };
    const onPointerAuto = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setAutoLayout(window.innerWidth >= 640 ? 'tablet' : 'mobile');
      }
    };
    mq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    window.addEventListener('keydown', onKeyAuto);
    window.addEventListener('pointerdown', onPointerAuto, { passive: true });
    return () => {
      mq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('keydown', onKeyAuto);
      window.removeEventListener('pointerdown', onPointerAuto);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new ApexSimEngine(mount, saveRef.current, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onSaveChange: (patch) => {
        const next: SaveData = {
          ...saveRef.current,
          ...patch,
        };
        saveRef.current = next;
        persistSave(next);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // PC keyboard shortcuts so desktop needs ZERO on-screen buttons!
  const hudRef = useRef<HudSnapshot | null>(null);
  hudRef.current = hud;
  const inspectedRef = useRef(inspectedCar);
  inspectedRef.current = inspectedCar;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const cur = hudRef.current;
      if (!cur?.started || e.repeat) return;

      if (e.code === 'KeyM' || e.code === 'Tab') {
        e.preventDefault();
        setOpenPanel((p) => (p === 'menu' ? 'none' : 'menu'));
      } else if (e.code === 'Escape') {
        if (inspectedRef.current) setInspectedCar(null);
        else setOpenPanel((p) => (p !== 'none' ? 'none' : 'menu'));
      } else if (e.code === 'KeyG') {
        setOpenPanel((p) => (p === 'garage' ? 'none' : 'garage'));
      } else if (e.code === 'KeyB') {
        setOpenPanel((p) => (p === 'jobs' ? 'none' : 'jobs'));
      } else if (e.code === 'KeyO') {
        setOpenPanel((p) => (p === 'online' ? 'none' : 'online'));
      } else if (e.code === 'KeyE' && cur.nearbyShowroomCar && !inspectedRef.current) {
        setOpenPanel('none');
        setInspectedCar({
          carId: cur.nearbyShowroomCar.carId,
          dealershipId: cur.nearbyShowroomCar.dealershipId,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const cycleDriveMode = () => {
    if (!hud) return;
    const order: DriveMode[] = ['grip', 'drift', 'awd'];
    const next = order[(order.indexOf(hud.driveMode) + 1) % order.length];
    engineRef.current?.setDriveMode(next);
  };

  const activeCar = hud ? getCarSpec(hud.activeCarId) : null;
  const timeIcon =
    hud?.timeOfDay === 'night' ? (
      <Moon className="w-3.5 h-3.5" />
    ) : hud?.timeOfDay === 'sunset' ? (
      <Sunset className="w-3.5 h-3.5" />
    ) : (
      <Sun className="w-3.5 h-3.5" />
    );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0f172a]">
      {/* Isolated WebGL canvas mount — React HUD never tears this down */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Title Screen — slow orbiting view around your parked 3D car */}
      {hud && !hud.started && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center justify-between">
            <div className="hud-panel px-7 py-2.5 flex items-center gap-3 text-sm">
              <span className="font-display font-bold tracking-widest text-white text-base">
                GBPD
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300 font-medium">Realistic Driving Sim</span>
            </div>
            <div className="hud-panel px-7 py-2 text-sm font-display font-bold text-emerald-400 tabular-nums">
              ${hud.cash.toLocaleString()}
            </div>
          </div>

          <div className="flex flex-col items-center text-center mb-6">
            <h1 className="font-display text-5xl sm:text-7xl font-bold text-white tracking-wider drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
              GBPD
            </h1>
            <p className="text-sm sm:text-base font-medium text-slate-200 mt-2 max-w-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              {isTouchDevice
                ? `90 km × 90 km open world with 4 walk-in dealerships & 8 cars. ${
                    touchLayout === 'tablet' ? 'Tablet' : 'Mobile'
                  } touch controls ready.`
                : '90 km × 90 km open world · Press M for Menu · G Garage · B Map · O Online · F Walk · C Camera.'}
            </p>
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => engineRef.current?.enterWorld()}
                className="sim-btn px-10 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg tracking-wide shadow-2xl whitespace-nowrap"
              >
                DRIVE NOW
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.enterWorld();
                  setOpenPanel('garage');
                }}
                className="sim-btn hud-panel hover:bg-white/15 px-6 py-3.5 rounded-2xl text-white font-display font-bold text-base flex items-center gap-2 whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-amber-400" />
                GARAGE
              </button>
            </div>
            {/* Clean device switcher on Title Screen so you can pick Keyboard, Mobile, or Tablet anytime */}
            <div className="pointer-events-auto hud-panel px-5 py-1.5 flex items-center gap-1.5 mt-4 shadow-xl">
              {(
                [
                  { id: 'pc', label: 'Keyboard', Icon: Monitor },
                  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                  { id: 'tablet', label: 'Tablet', Icon: Tablet },
                ] as { id: ControlMode; label: string; Icon: typeof Monitor }[]
              ).map(({ id, label, Icon }) => {
                const selected = activeLayout === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setControlMode(id)}
                    className={`sim-btn px-3 py-1.5 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 ${
                      selected
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Active Driving HUD */}
      {hud && hud.started && (
        <>
          {/* Top-Left: Cash + GTA Radar MiniMap (zero buttons!) */}
          <div className="pointer-events-none fixed top-3 left-3 sm:top-4 sm:left-4 z-20 flex flex-col gap-2">
            <div className="hud-panel px-6 py-2 shadow-xl flex items-center gap-2.5 text-xs sm:text-sm w-fit">
              <span className="font-display font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                ${hud.cash.toLocaleString()}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-semibold text-slate-200 whitespace-nowrap">
                {activeCar?.name}
              </span>
            </div>

            <div
              className={`pointer-events-auto w-fit ${
                activeLayout === 'mobile' ? 'hidden' : activeLayout === 'tablet' ? 'block' : 'hidden sm:block'
              }`}
            >
              <MiniMap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerHeading={hud.playerHeading}
                biomeLabel={hud.biomeLabel}
                entities={hud.mapEntities}
              />
            </div>
          </div>

          {/* Top-Center: Contextual prompts (buttons on Phone, clean text key-hints on PC!) */}
          <div className="pointer-events-none fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[90vw]">
            {hud.mission.status === 'active' && (
              <div className="pointer-events-auto hud-panel px-7 py-2 flex items-center gap-3 shadow-xl border-emerald-400/50">
                <div>
                  <div className="text-xs font-display font-bold text-emerald-400 whitespace-nowrap">
                    {hud.mission.label} · ${hud.mission.reward}
                    {hud.mission.goal > 1 ? ` (${Math.round(hud.mission.progress)}/${hud.mission.goal})` : ''}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate max-w-[260px]">
                    {hud.mission.instruction}
                  </div>
                </div>
                {isTouchDevice && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cancelMission()}
                    aria-label="Cancel job"
                    className="sim-btn w-7 h-7 rounded-lg bg-white/10 hover:bg-red-500/30 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {hud.statusBanner && (
              <div className="hud-panel px-7 py-1.5 text-xs font-semibold text-white shadow-lg whitespace-nowrap">
                {hud.statusBanner}
              </div>
            )}

            {hud.onFoot && hud.nearCar && (
              isTouchDevice ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleWalkMode()}
                  className="pointer-events-auto sim-btn bg-amber-500 active:bg-amber-400 text-slate-950 font-display font-bold text-xs px-5 py-2 flex items-center gap-1.5 shadow-lg whitespace-nowrap"
                >
                  <Car className="w-4 h-4" />
                  Enter Car
                </button>
              ) : (
                <div className="hud-panel px-7 py-1.5 text-xs font-semibold text-amber-300 shadow-lg whitespace-nowrap">
                  Press F to Enter Car
                </div>
              )
            )}

            {hud.nearDealerName && !hud.nearbyShowroomCar && !hud.statusBanner && (
              <div className="hud-panel px-7 py-1 text-xs font-display font-bold text-cyan-300 shadow-lg whitespace-nowrap">
                {hud.nearDealerName}
              </div>
            )}

            {hud.nearbyShowroomCar && !inspectedCar && (
              isTouchDevice ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPanel('none');
                    setInspectedCar({
                      carId: hud.nearbyShowroomCar!.carId,
                      dealershipId: hud.nearbyShowroomCar!.dealershipId,
                    });
                  }}
                  className="pointer-events-auto sim-btn bg-cyan-500 active:bg-cyan-400 text-slate-950 font-display font-bold text-xs px-5 py-2 flex items-center gap-1.5 shadow-lg whitespace-nowrap"
                >
                  <Car className="w-4 h-4" />
                  Inspect {getCarSpec(hud.nearbyShowroomCar.carId).name}
                </button>
              ) : (
                <div className="hud-panel px-7 py-1.5 text-xs font-semibold text-cyan-300 shadow-lg whitespace-nowrap">
                  Press E to Inspect {getCarSpec(hud.nearbyShowroomCar.carId).name}
                </div>
              )
            )}

            {!hud.onFoot && hud.nearGasStation && hud.fuel < 96 && (
              isTouchDevice ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.refuel()}
                  className="pointer-events-auto sim-btn bg-emerald-500 active:bg-emerald-400 text-slate-950 font-display font-bold text-xs px-5 py-2 flex items-center gap-1.5 shadow-lg whitespace-nowrap"
                >
                  <Fuel className="w-4 h-4" />
                  Refuel
                </button>
              ) : (
                <div className="hud-panel px-7 py-1.5 text-xs font-semibold text-emerald-300 shadow-lg whitespace-nowrap">
                  Press F to Refuel
                </div>
              )
            )}
          </div>

          {/* Top-Right: Speedometer (zero buttons!) */}
          <div className="pointer-events-none fixed top-3 right-3 sm:top-4 sm:right-4 z-20">
            <Speedometer
              speedKmh={hud.speedKmh}
              rpm={hud.rpm}
              gear={hud.gear}
              fuel={hud.fuel}
              nitro={hud.nitro}
              nitroActive={hud.nitroActive}
              driftScore={hud.driftScore}
              driftActive={hud.driftActive}
              engineOn={hud.engineOn}
            />
          </div>

          {/* Optional Garage & Tuning Panel */}
          {openPanel === 'garage' && (
            <GaragePanel
              cash={hud.cash}
              activeCarId={hud.activeCarId}
              ownedCars={hud.ownedCars}
              tuning={hud.tuning}
              onSelectOrBuyCar={(id) => engineRef.current?.selectOrBuyCar(id)}
              onUpdateTuning={(patch) => engineRef.current?.updateTuning(patch)}
              onClose={() => setOpenPanel('none')}
            />
          )}

          {/* Optional Car Simulator 2 Showroom Car Inspect Modal */}
          {inspectedCar && (
            <ShowroomModal
              carId={inspectedCar.carId}
              dealershipId={inspectedCar.dealershipId}
              cash={hud.cash}
              owned={hud.ownedCars.includes(inspectedCar.carId)}
              isCurrent={hud.activeCarId === inspectedCar.carId}
              onBuyOrDrive={(carId) => {
                engineRef.current?.selectOrBuyCar(carId, true);
                setInspectedCar(null);
              }}
              onClose={() => setInspectedCar(null)}
            />
          )}

          {/* Optional Jobs & Fast Travel Drawer */}
          {openPanel === 'jobs' && (
            <MissionsDrawer
              mission={hud.mission}
              onStartMission={(type) => engineRef.current?.startMission(type)}
              onCancelMission={() => engineRef.current?.cancelMission()}
              onTeleport={(place) => engineRef.current?.teleportTo(place)}
              onClose={() => setOpenPanel('none')}
            />
          )}

          {/* Optional Online Multiplayer Panel */}
          {openPanel === 'online' && (
            <MultiplayerPanel
              status={hud.mpStatus}
              room={hud.mpRoom}
              playerName={hud.mpPlayerName}
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              remotePlayers={hud.remotePlayers}
              chatMessages={hud.chatMessages}
              onSetName={(name) => engineRef.current?.setPlayerName(name)}
              onJoinRoom={(room) => engineRef.current?.joinRoom(room)}
              onSendChat={(text) => engineRef.current?.sendChat(text)}
              onTeleportToPlayer={(id) => engineRef.current?.teleportToPlayer(id)}
              onClose={() => setOpenPanel('none')}
            />
          )}

          {/* MOBILE & TABLET Multi-Touch Controls (completely hidden in PC / Keyboard mode!) */}
          {isTouchDevice && (
            <PhoneControls
              hud={hud}
              layout={touchLayout}
              steerStyle={phoneSteerStyle}
              menuOpen={openPanel === 'menu'}
              onToggleMenu={() => setOpenPanel((p) => (p === 'menu' ? 'none' : 'menu'))}
              onOpenGarage={() => setOpenPanel('garage')}
              onOpenMap={() => setOpenPanel('jobs')}
              onTouchInput={handleTouchInput}
              onToggleWalk={() => engineRef.current?.toggleWalkMode()}
              onCycleCamera={() => engineRef.current?.cycleCamera()}
              onToggleEngine={() => engineRef.current?.toggleEngine()}
              onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
              onToggleSignal={(mode) => engineRef.current?.toggleSignal(mode)}
              onHonk={() => engineRef.current?.honk()}
            />
          )}

          {/* Unified Quick Menu Popover (opened via M/Tab/Esc on PC or Menu button on Phone) */}
          {openPanel === 'menu' && (
            <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 hud-panel hud-modal px-8 py-4 shadow-2xl w-[min(400px,95vw)] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm text-white">Menu</span>
                <button
                  type="button"
                  onClick={() => setOpenPanel('none')}
                  aria-label="Close menu"
                  className="sim-btn w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Main Panels */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenPanel('garage')}
                  className="sim-btn px-2.5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-300 text-xs font-display font-bold flex items-center justify-center gap-1.5"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Garage
                </button>
                <button
                  type="button"
                  onClick={() => setOpenPanel('jobs')}
                  className="sim-btn px-2.5 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-300 text-xs font-display font-bold flex items-center justify-center gap-1.5"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => setOpenPanel('online')}
                  className="sim-btn px-2.5 py-2.5 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/35 border border-fuchsia-400/40 text-fuchsia-300 text-xs font-display font-bold flex items-center justify-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  {hud.mpStatus === 'connected' ? `Online (${hud.remotePlayers.length + 1})` : 'Online'}
                </button>
              </div>

              {/* Driving & Camera */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleWalkMode()}
                  className={`sim-btn px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
                    hud.onFoot ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  {hud.onFoot ? 'Drive' : 'Walk'}
                </button>

                <button
                  type="button"
                  onClick={cycleDriveMode}
                  className="sim-btn px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 text-xs font-display font-bold uppercase"
                >
                  {hud.driveMode}
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleCamera()}
                  className="sim-btn px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1 capitalize"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {hud.cameraMode}
                </button>
              </div>

              {/* World & Car Systems */}
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleTimeOfDay()}
                  className="sim-btn py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 flex flex-col items-center gap-0.5 text-[10px] font-semibold capitalize"
                >
                  {timeIcon}
                  <span>{hud.timeOfDay}</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleHeadlights()}
                  className={`sim-btn py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                    hud.headlightsOn ? 'bg-amber-400/25 text-amber-300 border border-amber-400/40' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Lights</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleEngine()}
                  className={`sim-btn py-2 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                    hud.engineOn ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/25 text-red-300'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Engine</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="sim-btn py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex flex-col items-center gap-0.5 text-[10px] font-semibold"
                >
                  {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{hud.muted ? 'Muted' : 'Sound'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.respawn()}
                  className="sim-btn py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex flex-col items-center gap-0.5 text-[10px] font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Doors, Hood, Trunk, Signals & Horn */}
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleDoors()}
                  className={`sim-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.doorsOpen ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  Doors
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleHood()}
                  className={`sim-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.hoodOpen ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  Hood
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleTrunk()}
                  className={`sim-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.trunkOpen ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  Trunk
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSignal('left')}
                  aria-label="Left turn signal"
                  className={`sim-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.signalMode === 'left' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSignal('hazard')}
                  aria-label="Hazard lights"
                  className={`sim-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.signalMode === 'hazard' ? 'bg-red-500 text-white font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSignal('right')}
                  aria-label="Right turn signal"
                  className={`sim-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold ${
                    hud.signalMode === 'right' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.honk()}
                  className="sim-btn px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  Horn
                </button>
              </div>

              {/* Graphics Quality */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-[11px] font-semibold text-slate-400">Graphics</span>
                <div className="flex items-center gap-1">
                  {(['realistic', 'balanced', 'low'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => engineRef.current?.setGraphicsQuality(q)}
                      className={`sim-btn px-2 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                        hud.graphicsQuality === q
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-white/10 hover:bg-white/20 text-slate-200'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Controls Mode (Auto / Keyboard / Mobile / Tablet) */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-[11px] font-semibold text-slate-400">Controls</span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'pc', label: 'Keys' },
                      { id: 'mobile', label: 'Mobile' },
                      { id: 'tablet', label: 'Tablet' },
                    ] as { id: ControlMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setControlMode(m.id)}
                      className={`sim-btn px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        controlMode === m.id
                          ? 'bg-sky-500 text-slate-950 font-bold'
                          : 'bg-white/10 hover:bg-white/20 text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Touch Steering Style (Wheel vs Arrows) — shown only in Mobile/Tablet mode */}
              {isTouchDevice && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <span className="text-[11px] font-semibold text-slate-400">Steering</span>
                  <div className="flex items-center gap-1">
                    {(['wheel', 'arrows'] as PhoneSteerStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setPhoneSteerStyle(style)}
                        className={`sim-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                          phoneSteerStyle === style
                            ? 'bg-sky-500 text-slate-950 font-bold'
                            : 'bg-white/10 hover:bg-white/20 text-slate-200'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isTouchDevice && (
                <div className="text-[10px] text-slate-400 text-center pt-1 border-t border-white/10">
                  M Menu · G Garage · B Map · O Online · F Walk · C Cam · L Lights · I Engine · R Reset · H Horn
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
