import { useState } from 'react';
import {
  BEACH_SHORE_X,
  CIRCUIT_CENTER,
  CITY_ROADS,
  ISLAND_CENTER_X,
  OUTER_CITIES,
  RING_ROAD,
  ROUNDABOUT_POS,
  WORLD_HALF_SIZE,
} from '../sim/config';
import { MiniMapEntity } from '../sim/types';

interface MiniMapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  biomeLabel: string;
  entities: MiniMapEntity[];
}

export function MiniMap({
  playerX,
  playerZ,
  playerHeading,
  biomeLabel,
  entities,
}: MiniMapProps) {
  const [zoom, setZoom] = useState<'gta' | 'world'>('gta');
  const size = 156;
  const half = size * 0.5;
  const distKm = Math.hypot(playerX, playerZ) / 1000;

  // GTA-style heading-up rotating radar parameters
  // 1 pixel = 3.2m (~500m visible diameter around your car, moving smoothly with you!)
  const gtaScale = 0.28;
  // Screen rotation so player's forward heading always points straight UP on the radar
  // Heading 0 = looking -Z (North = up). Turning left increases heading (+rad), so world rotates clockwise (+deg).
  const rotateDeg = (playerHeading * 180) / Math.PI;
  const northRad = -playerHeading - Math.PI / 2;
  const northX = half + Math.cos(northRad) * (half - 10);
  const northY = half + Math.sin(northRad) * (half - 10);

  // Full 90 km continent overview mode
  const worldSpan = WORLD_HALF_SIZE * 2.15;
  const toWorld = (v: number) => ((v + worldSpan * 0.5) / worldSpan) * size;

  return (
    <div
      className="hud-panel px-5 py-2 shadow-xl cursor-pointer select-none"
      aria-label="GTA-style radar mini map"
      title={zoom === 'gta' ? 'Click for 90 km map' : 'Click for radar'}
      onClick={() => setZoom((z) => (z === 'gta' ? 'world' : 'gta'))}
    >
      <div className="relative">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className={zoom === 'gta' ? 'rounded-full bg-[#112438] border border-white/20' : 'rounded-xl bg-[#18232d]'}
        >
          {zoom === 'gta' ? (
            <>
              <defs>
                <clipPath id="gta-radar-clip">
                  <circle cx={half} cy={half} r={half - 1} />
                </clipPath>
              </defs>

              <g clipPath="url(#gta-radar-clip)">
                {/* Move & rotate the entire world underneath the fixed center player arrow */}
                <g transform={`translate(${half}, ${half}) rotate(${rotateDeg}) scale(${gtaScale}) translate(${-playerX}, ${-playerZ})`}>
                  {/* Endless land base so edges never turn blank */}
                  <rect x={-48000} y={-48000} width={48000 + BEACH_SHORE_X} height={96000} fill="#1f3138" />
                  {/* Ocean East of shoreline */}
                  <rect x={BEACH_SHORE_X} y={-48000} width={50000} height={96000} fill="#0e3f69" />
                  {/* Biome ground regions */}
                  <rect x={-48000} y={220} width={48160} height={16000} fill="#4a3324" />
                  <rect x={-48000} y={16000} width={48750} height={32000} fill="#8c8376" />
                  <rect x={-48000} y={-48000} width={47760} height={47780} fill="#1d3528" />
                  <rect x={-48000} y={-48000} width={48750} height={30000} fill="#31495c" />
                  <rect x={-230} y={-230} width={460} height={460} fill="#252e3a" />

                  {/* Outer satellite city footprints & avenue grids (flush at ±172) */}
                  {OUTER_CITIES.map((c) =>
                    c.axis === 'island' ? (
                      <circle key={c.id} cx={c.x} cy={c.z} r={92} fill="none" stroke="#94a3b8" strokeWidth={20} />
                    ) : (
                      <g key={c.id}>
                        <rect x={c.x - 178} y={c.z - 178} width={356} height={356} fill="#252e3a" />
                        {[-172, -88, 88, 172].map((off) =>
                          c.axis === 'ns' ? (
                            <line key={`v-${off}`} x1={c.x + off} y1={c.z - 172} x2={c.x + off} y2={c.z + 172} stroke="#738299" strokeWidth={14} />
                          ) : (
                            <line key={`h-${off}`} x1={c.x - 172} y1={c.z + off} x2={c.x + 172} y2={c.z + off} stroke="#738299" strokeWidth={14} />
                          )
                        )}
                        {[-172, -96, 0, 96, 172].map((off) =>
                          c.axis === 'ns' ? (
                            <line key={`c-${off}`} x1={c.x - 172} y1={c.z + off} x2={c.x + 172} y2={c.z + off} stroke="#738299" strokeWidth={14} />
                          ) : (
                            <line key={`c-${off}`} x1={c.x + off} y1={c.z - 172} x2={c.x + off} y2={c.z + 172} stroke="#738299" strokeWidth={14} />
                          )
                        )}
                      </g>
                    )
                  )}

                  {/* Horizon Island */}
                  <circle cx={ISLAND_CENTER_X} cy={0} r={420} fill="#d6b880" stroke="#38bdf8" strokeWidth={24} />

                  {/* Ring Highway (-640..+640) */}
                  <rect
                    x={-RING_ROAD}
                    y={-RING_ROAD}
                    width={RING_ROAD * 2}
                    height={RING_ROAD * 2}
                    fill="none"
                    stroke="#64748b"
                    strokeWidth={22}
                  />

                  {/* 90 km Trans-Continental Expressways */}
                  <line x1={0} y1={-WORLD_HALF_SIZE} x2={0} y2={WORLD_HALF_SIZE} stroke="#94a3b8" strokeWidth={24} />
                  <line x1={-WORLD_HALF_SIZE} y1={0} x2={BEACH_SHORE_X} y2={0} stroke="#94a3b8" strokeWidth={24} />
                  {/* Coastal Pier & Ocean Mega Bridge */}
                  <line x1={668} y1={0} x2={ISLAND_CENTER_X} y2={0} stroke="#7dd3fc" strokeWidth={22} />

                  {/* Downtown City Streets (flush at ±180, no dead-end stubs) */}
                  {CITY_ROADS.filter((r) => r !== 0).map((r) => (
                    <g key={r}>
                      <line x1={r} y1={-180} x2={r} y2={180} stroke="#738299" strokeWidth={14} />
                      <line x1={-180} y1={r} x2={180} y2={r} stroke="#738299" strokeWidth={14} />
                    </g>
                  ))}

                  {/* Euro Roundabout */}
                  <circle
                    cx={ROUNDABOUT_POS.x}
                    cy={ROUNDABOUT_POS.z}
                    r={ROUNDABOUT_POS.radius}
                    fill="none"
                    stroke="#cbd5e1"
                    strokeWidth={18}
                  />

                  {/* Race Circuit Loop */}
                  <ellipse
                    cx={CIRCUIT_CENTER.x}
                    cy={CIRCUIT_CENTER.z}
                    rx={152}
                    ry={118}
                    fill="#1f252e"
                    stroke="#cbd5e1"
                    strokeWidth={18}
                  />

                  {/* Moving World Markers */}
                  {entities.map((e, i) => {
                    if (e.kind === 'traffic') {
                      return <circle key={i} cx={e.x} cy={e.z} r={5.5} fill="#cbd5e1" opacity={0.8} />;
                    }
                    if (e.kind === 'player') {
                      return <circle key={i} cx={e.x} cy={e.z} r={14} fill="#e879f9" stroke="#ffffff" strokeWidth={4} />;
                    }
                    if (e.kind === 'dealer') {
                      return (
                        <rect
                          key={i}
                          x={e.x - 13}
                          y={e.z - 13}
                          width={26}
                          height={26}
                          rx={5}
                          fill="#06b6d4"
                          stroke="#083344"
                          strokeWidth={3}
                        />
                      );
                    }
                    if (e.kind === 'gas') {
                      return <circle key={i} cx={e.x} cy={e.z} r={11} fill="#ef4444" stroke="#0f172a" strokeWidth={3} />;
                    }
                    if (e.kind === 'ramp') {
                      return <circle key={i} cx={e.x} cy={e.z} r={10} fill="#f59e0b" />;
                    }
                    if (e.kind === 'landmark') {
                      return (
                        <polygon
                          key={i}
                          points={`${e.x},${e.z - 13} ${e.x + 11},${e.z} ${e.x},${e.z + 13} ${e.x - 11},${e.z}`}
                          fill="#f8fafc"
                          stroke="#0f172a"
                          strokeWidth={2.5}
                        />
                      );
                    }
                    return <circle key={i} cx={e.x} cy={e.z} r={18} fill="#10b981" stroke="#ffffff" strokeWidth={4} />;
                  })}
                </g>

                {/* Subtle radar center ring & crisp upward-pointing player arrow */}
                <circle cx={half} cy={half} r={half - 1} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={2} />
                <g transform={`translate(${half}, ${half})`}>
                  <polygon points="0,-9 6.5,7 0,3.2 -6.5,7" fill="#f59e0b" stroke="#0f172a" strokeWidth={1.6} />
                </g>
              </g>

              {/* Orbiting North compass badge */}
              <g transform={`translate(${northX}, ${northY})`}>
                <circle r={8.5} fill="#0f172a" stroke="#f59e0b" strokeWidth={1.4} />
                <text textAnchor="middle" dominantBaseline="central" fontSize="8.5" fontWeight="bold" fill="#f59e0b">
                  N
                </text>
              </g>
            </>
          ) : (
            <>
              {/* Full 90 km x 90 km Continent Overview */}
              <rect x={0} y={0} width={size} height={toWorld(-1200)} fill="#1f3a34" />
              <rect x={0} y={0} width={size} height={toWorld(-18000)} fill="#3b5369" opacity={0.6} />
              <rect x={0} y={toWorld(1200)} width={size} height={size - toWorld(1200)} fill="#6b442b" opacity={0.65} />
              <rect x={0} y={toWorld(18000)} width={size} height={size - toWorld(18000)} fill="#cfc5b4" opacity={0.42} />
              <rect x={toWorld(745)} y={0} width={size - toWorld(745)} height={size} fill="#0e3c62" />

              <circle cx={toWorld(0)} cy={toWorld(0)} r={(15000 / worldSpan) * size} fill="none" stroke="#94a3b8" strokeOpacity={0.22} strokeDasharray="3 3" />
              <circle cx={toWorld(0)} cy={toWorld(0)} r={(30000 / worldSpan) * size} fill="none" stroke="#94a3b8" strokeOpacity={0.22} strokeDasharray="3 3" />
              <circle cx={toWorld(0)} cy={toWorld(0)} r={(45000 / worldSpan) * size} fill="none" stroke="#f59e0b" strokeOpacity={0.3} />

              <line x1={toWorld(0)} y1={toWorld(-WORLD_HALF_SIZE)} x2={toWorld(0)} y2={toWorld(WORLD_HALF_SIZE)} stroke="#e2e8f0" strokeWidth={2.2} />
              <line x1={toWorld(-WORLD_HALF_SIZE)} y1={toWorld(0)} x2={toWorld(760)} y2={toWorld(0)} stroke="#e2e8f0" strokeWidth={2.2} />
              <line x1={toWorld(760)} y1={toWorld(0)} x2={toWorld(ISLAND_CENTER_X)} y2={toWorld(0)} stroke="#38bdf8" strokeWidth={2.4} />

              <circle cx={toWorld(ISLAND_CENTER_X)} cy={toWorld(0)} r={4.5} fill="#dcc08c" stroke="#38bdf8" strokeWidth={1} />
              <rect x={toWorld(0) - 4} y={toWorld(0) - 4} width={8} height={8} rx={2} fill="#06b6d4" stroke="#0f172a" strokeWidth={0.8} />
              {OUTER_CITIES.map((c) => (
                <rect
                  key={c.id}
                  x={toWorld(c.x) - 3.2}
                  y={toWorld(c.z) - 3.2}
                  width={6.4}
                  height={6.4}
                  rx={1.5}
                  fill={c.accentHex}
                  stroke="#0f172a"
                  strokeWidth={0.8}
                />
              ))}

              {entities
                .filter((e) => e.kind === 'player')
                .map((e, i) => (
                  <circle key={`p-${i}`} cx={toWorld(e.x)} cy={toWorld(e.z)} r={3.4} fill="#e879f9" stroke="#fff" strokeWidth={1} />
                ))}
              {entities
                .filter((e) => e.kind === 'mission')
                .map((e, i) => (
                  <circle key={i} cx={toWorld(e.x)} cy={toWorld(e.z)} r={4} fill="#10b981" stroke="#fff" strokeWidth={1} />
                ))}

              <text x={toWorld(0)} y={11} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#e2e8f0">45km N</text>
              <text x={toWorld(0)} y={size - 5} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#e2e8f0">45km S</text>
              <text x={6} y={toWorld(0) - 5} fontSize="7.5" fontWeight="bold" fill="#e2e8f0">45W</text>
              <text x={size - 6} y={toWorld(0) - 5} textAnchor="end" fontSize="7.5" fontWeight="bold" fill="#7dd3fc">45E</text>

              <g
                transform={`translate(${Math.max(6, Math.min(size - 6, toWorld(playerX)))}, ${Math.max(6, Math.min(size - 6, toWorld(playerZ)))}) rotate(${(-playerHeading * 180) / Math.PI})`}
              >
                <polygon points="0,-5.5 4,4.5 0,2.2 -4,4.5" fill="#f59e0b" stroke="#0f172a" strokeWidth={0.9} />
              </g>
            </>
          )}
        </svg>
      </div>

      <div className="px-1.5 pt-1 flex flex-col gap-0.5">
        <div className="text-[11px] font-display font-bold text-white leading-tight truncate text-center">
          {biomeLabel}
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold text-slate-400">
          {zoom === 'world' ? (
            <>
              <span className="text-amber-400 tabular-nums">{distKm.toFixed(1)} km out</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">90×90 km</span>
            </>
          ) : (
            <>
              <span className="text-cyan-400">Dealers</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-400">Fuel</span>
              <span aria-hidden="true">·</span>
              <span className="text-fuchsia-400">Friends</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
