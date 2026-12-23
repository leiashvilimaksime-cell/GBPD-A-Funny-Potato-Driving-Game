import { Send, Users, Wifi, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { getCarSpec } from '../sim/config';
import { ChatMessage, ConnectionStatus, RemotePlayerState } from '../sim/types';

interface MultiplayerPanelProps {
  status: ConnectionStatus;
  room: string;
  playerName: string;
  playerX: number;
  playerZ: number;
  remotePlayers: RemotePlayerState[];
  chatMessages: ChatMessage[];
  onSetName: (name: string) => void;
  onJoinRoom: (room: string) => void;
  onSendChat: (text: string) => void;
  onTeleportToPlayer: (playerId: string) => void;
  onClose: () => void;
}

const QUICK_CHATS = ['Meet at Metro!', 'Race?', 'Follow me', 'Nice car!'];

export function MultiplayerPanel({
  status,
  room,
  playerName,
  playerX,
  playerZ,
  remotePlayers,
  chatMessages,
  onSetName,
  onJoinRoom,
  onSendChat,
  onTeleportToPlayer,
  onClose,
}: MultiplayerPanelProps) {
  const [nameDraft, setNameDraft] = useState(playerName);
  const [roomDraft, setRoomDraft] = useState(room);
  const [chatDraft, setChatDraft] = useState('');

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameDraft.trim()) onSetName(nameDraft.trim());
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(roomDraft.trim() || 'global');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    onSendChat(chatDraft.trim());
    setChatDraft('');
  };

  return (
    <div
      className="hud-panel hud-modal fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-20 z-30 w-auto sm:w-[min(480px,95vw)] max-h-[68vh] overflow-y-auto px-8 py-4 shadow-2xl"
      role="dialog"
      aria-label="Multiplayer lobby and chat"
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-fuchsia-400" />
          <div>
            <h3 className="font-display font-bold text-base text-white leading-tight">
              Online Free Roam
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium mt-0.5">
              {status === 'connected' ? (
                <>
                  <Wifi className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Live · Room: {room}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-amber-400" />
                  <span className="text-amber-300 capitalize">{status}...</span>
                </>
              )}
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">{remotePlayers.length + 1} in room</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close multiplayer panel"
          className="sim-btn w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Name & Room Switcher */}
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <form onSubmit={handleSaveName} className="flex gap-1.5">
          <input
            type="text"
            value={nameDraft}
            maxLength={16}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Your name"
            aria-label="Driver name"
            className="min-w-0 flex-1 rounded-lg bg-white/8 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none focus:border-fuchsia-400"
          />
          <button
            type="submit"
            className="sim-btn px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white whitespace-nowrap"
          >
            Set
          </button>
        </form>

        <form onSubmit={handleJoinRoom} className="flex gap-1.5">
          <input
            type="text"
            value={roomDraft}
            maxLength={16}
            onChange={(e) => setRoomDraft(e.target.value)}
            placeholder="Room code"
            aria-label="Room code"
            className="min-w-0 flex-1 rounded-lg bg-white/8 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="sim-btn px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 whitespace-nowrap"
          >
            Join
          </button>
        </form>
      </div>

      {/* Live Players List */}
      <div className="mt-3.5 pt-3 border-t border-white/10">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
          Other Drivers ({remotePlayers.length})
        </div>
        {remotePlayers.length === 0 ? (
          <p className="text-xs text-slate-400">
            No other drivers in <span className="text-white font-semibold">{room}</span> yet. Share the room code or open another tab/device to drive together!
          </p>
        ) : (
          <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
            {remotePlayers.map((p) => {
              const distM = Math.hypot(p.x - playerX, p.z - playerZ);
              const distLabel =
                distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${Math.round(distM)} m`;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/6 border border-white/10 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold text-white flex items-center gap-1.5 truncate">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-none shrink-0 border border-white/40"
                        style={{ backgroundColor: p.paintHex }}
                      />
                      {p.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {getCarSpec(p.carId).name} · {distLabel} away
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onTeleportToPlayer(p.id);
                      onClose();
                    }}
                    className="sim-btn px-2.5 py-1 rounded-lg bg-fuchsia-500/85 hover:bg-fuchsia-400 text-slate-950 font-display font-bold text-[11px] whitespace-nowrap shrink-0"
                  >
                    TP
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Chat */}
      <div className="mt-3.5 pt-3 border-t border-white/10">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {QUICK_CHATS.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSendChat(phrase)}
              className="sim-btn px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap"
            >
              {phrase}
            </button>
          ))}
        </div>

        <div className="max-h-24 overflow-y-auto space-y-1 mb-2 pr-1">
          {chatMessages.length === 0 ? (
            <div className="text-[11px] text-slate-500">Say hi to drivers in this room.</div>
          ) : (
            chatMessages.map((m, idx) => (
              <div key={`${m.ts}-${idx}`} className="text-xs text-slate-200 leading-snug break-words">
                <span className="font-bold text-fuchsia-300">{m.name}: </span>
                <span>{m.text}</span>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSendChat} className="flex gap-1.5">
          <input
            type="text"
            value={chatDraft}
            maxLength={80}
            onChange={(e) => setChatDraft(e.target.value)}
            placeholder="Message room..."
            aria-label="Chat message"
            className="min-w-0 flex-1 rounded-lg bg-white/8 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none focus:border-fuchsia-400"
          />
          <button
            type="submit"
            aria-label="Send message"
            className="sim-btn px-3 py-1.5 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 font-bold text-xs flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
