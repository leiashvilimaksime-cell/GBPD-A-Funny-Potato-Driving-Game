import { CarId, ChatMessage, ConnectionStatus, RemotePlayerState, SignalMode } from './types';

export interface LocalSyncPayload {
  name: string;
  carId: CarId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  headlightsOn: boolean;
  braking: boolean;
  signalMode: SignalMode;
  doorsOpen: boolean;
  hoodOpen: boolean;
  trunkOpen: boolean;
  onFoot: boolean;
}

export interface MultiplayerCallbacks {
  onStatusChange: (status: ConnectionStatus, selfId: string | null, room: string) => void;
  onPlayersChange: (players: RemotePlayerState[]) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onRemoteHorn: (playerId: string) => void;
}

export class MultiplayerClient {
  private callbacks: MultiplayerCallbacks;
  private ws: WebSocket | null = null;
  private room = 'global';
  private selfId: string | null = null;
  private status: ConnectionStatus = 'offline';
  private players = new Map<string, RemotePlayerState>();
  private lastJoinPayload: LocalSyncPayload | null = null;
  private reconnectTimer = 0;
  private reconnectDelay = 1200;
  private lastSentAt = 0;
  private disposed = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  connect(room: string, initial: LocalSyncPayload) {
    this.room = room.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 16) || 'global';
    this.lastJoinPayload = initial;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJoin();
      return;
    }
    this.openSocket();
  }

  private openSocket() {
    if (this.disposed) return;
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close error
      }
      this.ws = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    this.setStatus('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed || this.ws !== ws) return;
      this.reconnectDelay = 1200;
      this.sendJoin();
    };

    ws.onmessage = (event) => {
      if (this.disposed || this.ws !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'welcome') {
        this.selfId = typeof msg.id === 'string' ? msg.id : null;
        this.room = typeof msg.room === 'string' ? msg.room : this.room;
        this.players.clear();
        const list = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
        for (const p of list) {
          if (p && p.id && p.id !== this.selfId) {
            this.players.set(p.id, p);
          }
        }
        this.setStatus('connected');
        this.emitPlayers();
      } else if (msg.type === 'player:joined') {
        const p = msg.player as RemotePlayerState | undefined;
        if (p && p.id && p.id !== this.selfId && !this.players.has(p.id)) {
          this.players.set(p.id, p);
          this.emitPlayers();
        }
      } else if (msg.type === 'player:updated') {
        const p = msg.player as RemotePlayerState | undefined;
        if (p && p.id && p.id !== this.selfId) {
          this.players.set(p.id, p);
          this.emitPlayers();
        }
      } else if (msg.type === 'player:left') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id && this.players.delete(id)) {
          this.emitPlayers();
        }
      } else if (msg.type === 'player:horn') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id && id !== this.selfId) {
          this.callbacks.onRemoteHorn(id);
        }
      } else if (msg.type === 'chat') {
        if (typeof msg.text === 'string' && typeof msg.name === 'string') {
          this.callbacks.onChatMessage({
            id: typeof msg.id === 'string' ? msg.id : 'sys',
            name: msg.name,
            text: msg.text,
            ts: typeof msg.ts === 'number' ? msg.ts : Date.now(),
          });
        }
      }
    };

    ws.onclose = () => {
      if (this.disposed || this.ws !== ws) return;
      this.ws = null;
      this.selfId = null;
      this.players.clear();
      this.setStatus('offline');
      this.emitPlayers();
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will handle cleanup & reconnect
    };
  }

  private sendJoin() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.lastJoinPayload) return;
    this.ws.send(
      JSON.stringify({
        type: 'join',
        room: this.room,
        ...this.lastJoinPayload,
      })
    );
  }

  sendState(payload: LocalSyncPayload) {
    this.lastJoinPayload = payload;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.selfId) return;
    const now = performance.now();
    if (now - this.lastSentAt < 65) return; // ~15 Hz smooth sync
    this.lastSentAt = now;
    this.ws.send(
      JSON.stringify({
        type: 'state',
        ...payload,
      })
    );
  }

  sendHorn() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.selfId) return;
    this.ws.send(JSON.stringify({ type: 'horn' }));
  }

  sendChat(text: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.selfId) return;
    const cleaned = text.trim().slice(0, 80);
    if (!cleaned) return;
    this.ws.send(JSON.stringify({ type: 'chat', text: cleaned }));
  }

  private scheduleReconnect() {
    if (this.disposed) return;
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(6000, this.reconnectDelay * 1.5);
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.callbacks.onStatusChange(status, this.selfId, this.room);
  }

  private emitPlayers() {
    this.callbacks.onPlayersChange(Array.from(this.players.values()));
  }

  getPlayers(): RemotePlayerState[] {
    return Array.from(this.players.values());
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getRoom(): string {
    return this.room;
  }

  destroy() {
    this.disposed = true;
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.players.clear();
  }
}
