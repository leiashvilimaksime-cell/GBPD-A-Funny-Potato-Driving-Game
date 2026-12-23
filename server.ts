import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_CARS = new Set([
  'coupe',
  'urban',
  'sedan',
  'kuro',
  'suv',
  'pickup',
  'gt',
  'spyder',
]);
const VALID_SIGNALS = new Set(['off', 'left', 'right', 'hazard']);
const MAX_PLAYERS_PER_ROOM = 24;
const WORLD_LIMIT = 45500;

interface ServerPlayer {
  id: string;
  room: string;
  name: string;
  carId: string;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  headlightsOn: boolean;
  braking: boolean;
  signalMode: string;
  doorsOpen: boolean;
  hoodOpen: boolean;
  trunkOpen: boolean;
  onFoot: boolean;
}

interface ClientConn {
  ws: WebSocket;
  id: string;
  room: string;
  isAlive: boolean;
  lastStateAt: number;
  lastChatAt: number;
  lastHornAt: number;
}

const rooms = new Map<string, Map<string, ServerPlayer>>();
const roomSockets = new Map<string, Set<ClientConn>>();
let nextClientSeq = 1;

function cleanText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
  return trimmed || fallback;
}

function cleanRoom(raw: unknown): string {
  if (typeof raw !== 'string') return 'global';
  const r = raw
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 16);
  return r || 'global';
}

function cleanHex(raw: unknown, fallback = '#D92638'): string {
  if (typeof raw !== 'string') return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

function clampCoord(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, n));
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: string, payload: unknown, excludeId?: string) {
  const conns = roomSockets.get(room);
  if (!conns) return;
  const msg = JSON.stringify(payload);
  for (const c of conns) {
    if (excludeId && c.id === excludeId) continue;
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  }
}

function removeFromRoom(conn: ClientConn) {
  const rPlayers = rooms.get(conn.room);
  const rSockets = roomSockets.get(conn.room);
  if (rPlayers) {
    rPlayers.delete(conn.id);
    if (rPlayers.size === 0) rooms.delete(conn.room);
  }
  if (rSockets) {
    rSockets.delete(conn);
    if (rSockets.size === 0) roomSockets.delete(conn.room);
  }
  broadcastRoom(conn.room, { type: 'player:left', id: conn.id });
  broadcastRoom(conn.room, {
    type: 'room:info',
    room: conn.room,
    count: rPlayers ? rPlayers.size : 0,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rooms', (_req, res) => {
    const summary: { room: string; count: number }[] = [];
    for (const [room, map] of rooms.entries()) {
      summary.push({ room, count: map.size });
    }
    res.json({ rooms: summary });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    const id = `p${nextClientSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const conn: ClientConn = {
      ws,
      id,
      room: 'global',
      isAlive: true,
      lastStateAt: 0,
      lastChatAt: 0,
      lastHornAt: 0,
    };

    ws.on('pong', () => {
      conn.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawBuf));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      const now = Date.now();

      if (msg.type === 'join') {
        const targetRoom = cleanRoom(msg.room);
        const existingPlayers = rooms.get(targetRoom);
        if (existingPlayers && existingPlayers.size >= MAX_PLAYERS_PER_ROOM && !existingPlayers.has(id)) {
          sendJson(ws, { type: 'error', message: 'Room is full (24 max)' });
          return;
        }

        // Remove from prior room if switching
        if (rooms.get(conn.room)?.has(conn.id)) {
          removeFromRoom(conn);
        }

        conn.room = targetRoom;
        let rPlayers = rooms.get(targetRoom);
        if (!rPlayers) {
          rPlayers = new Map();
          rooms.set(targetRoom, rPlayers);
        }
        let rSockets = roomSockets.get(targetRoom);
        if (!rSockets) {
          rSockets = new Set();
          roomSockets.set(targetRoom, rSockets);
        }

        const carId = typeof msg.carId === 'string' && VALID_CARS.has(msg.carId) ? msg.carId : 'coupe';
        const player: ServerPlayer = {
          id,
          room: targetRoom,
          name: cleanText(msg.name, 16, `Driver ${id.slice(1, 4)}`),
          carId,
          paintHex: cleanHex(msg.paintHex, '#D92638'),
          x: clampCoord(msg.x, -12),
          y: clampNum(msg.y, -5, 220, 0),
          z: clampCoord(msg.z, 14),
          heading: clampNum(msg.heading, -100, 100, 0),
          speedKmh: 0,
          headlightsOn: Boolean(msg.headlightsOn),
          braking: false,
          signalMode: 'off',
          doorsOpen: false,
          hoodOpen: false,
          trunkOpen: false,
          onFoot: false,
        };

        rPlayers.set(id, player);
        rSockets.add(conn);

        sendJson(ws, {
          type: 'welcome',
          id,
          room: targetRoom,
          players: Array.from(rPlayers.values()),
        });
        broadcastRoom(targetRoom, { type: 'player:joined', player }, id);
        broadcastRoom(targetRoom, {
          type: 'room:info',
          room: targetRoom,
          count: rPlayers.size,
        });
        return;
      }

      const rPlayers = rooms.get(conn.room);
      const me = rPlayers?.get(conn.id);
      if (!me) return;

      if (msg.type === 'state') {
        if (now - conn.lastStateAt < 40) return; // cap at ~25 Hz per client
        conn.lastStateAt = now;

        if (typeof msg.carId === 'string' && VALID_CARS.has(msg.carId)) me.carId = msg.carId;
        if (typeof msg.name === 'string') me.name = cleanText(msg.name, 16, me.name);
        me.paintHex = cleanHex(msg.paintHex, me.paintHex);
        me.x = clampCoord(msg.x, me.x);
        me.y = clampNum(msg.y, -5, 220, me.y);
        me.z = clampCoord(msg.z, me.z);
        me.heading = clampNum(msg.heading, -1000, 1000, me.heading);
        me.speedKmh = clampNum(msg.speedKmh, 0, 650, 0);
        me.headlightsOn = Boolean(msg.headlightsOn);
        me.braking = Boolean(msg.braking);
        me.signalMode =
          typeof msg.signalMode === 'string' && VALID_SIGNALS.has(msg.signalMode)
            ? msg.signalMode
            : 'off';
        me.doorsOpen = Boolean(msg.doorsOpen);
        me.hoodOpen = Boolean(msg.hoodOpen);
        me.trunkOpen = Boolean(msg.trunkOpen);
        me.onFoot = Boolean(msg.onFoot);

        broadcastRoom(conn.room, { type: 'player:updated', player: me }, id);
        return;
      }

      if (msg.type === 'horn') {
        if (now - conn.lastHornAt < 450) return;
        conn.lastHornAt = now;
        broadcastRoom(conn.room, { type: 'player:horn', id }, id);
        return;
      }

      if (msg.type === 'chat') {
        if (now - conn.lastChatAt < 500) return;
        conn.lastChatAt = now;
        const text = cleanText(msg.text, 80, '');
        if (!text) return;
        broadcastRoom(conn.room, {
          type: 'chat',
          id,
          name: me.name,
          text,
          ts: now,
        });
      }
    });

    ws.on('close', () => {
      if (rooms.get(conn.room)?.has(conn.id)) {
        removeFromRoom(conn);
      }
    });

    ws.on('error', () => {
      if (rooms.get(conn.room)?.has(conn.id)) {
        removeFromRoom(conn);
      }
    });
  });

  // Periodic heartbeat cleanup for dropped sockets
  const interval = setInterval(() => {
    for (const rSockets of roomSockets.values()) {
      for (const c of rSockets) {
        if (!c.isAlive) {
          c.ws.terminate();
          continue;
        }
        c.isAlive = false;
        c.ws.ping();
      }
    }
  }, 25000);

  wss.on('close', () => clearInterval(interval));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Drive server running on http://0.0.0.0:${PORT} (WebSocket /ws)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
