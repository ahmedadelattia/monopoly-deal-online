import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, Check, Copy, Globe, Plus, X } from "lucide-react";
import type { ClientGameState, GameSettings } from "../../types/game";
import { useI18n } from "../../i18n";
import { capitalize } from "../../i18n/format";
import { useGameStore } from "../../hooks/useGameStore";
import { copyToClipboard, getJoinUrl } from "../../utils/room-link";
import { PageBar, type MusicProps } from "../common/PageBar";
import { Sheet } from "../common/Sheet";
import { GameSettingsPanel } from "./GameSettingsPanel";
import { RoomQrCode } from "./RoomQrCode";

function CopyLink({ code }: { code: string }) {
  const t = useI18n((s) => s.t);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = () => void copyToClipboard(getJoinUrl(code)).then((ok) => {
    if (!ok) return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  });
  return (
    <button type="button" className="btn btn-secondary" onClick={copy} title={t.waiting.copyLinkHint}>
      {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
      <span aria-live="polite">{copied ? t.waiting.copied : t.waiting.copyLink}</span>
    </button>
  );
}

export function WaitingRoom({ gameState, playerId, onStartGame, onUpdateSettings, onAddBot, onRemovePlayer, onUpdateName, onSetPublic, onLeave, musicControls }: {
  gameState: ClientGameState;
  playerId: string;
  onStartGame: () => void;
  onUpdateSettings: (settings: GameSettings) => void;
  onAddBot: () => void;
  onRemovePlayer?: (id: string) => void;
  onUpdateName?: (name: string) => void;
  onSetPublic?: (isPublic: boolean) => void;
  onLeave: () => void;
  musicControls?: MusicProps;
}) {
  const t = useI18n((s) => s.t);
  const soc = useGameStore((s) => s.useSocialistTheme);
  const [bigQr, setBigQr] = useState(false);
  const { players } = gameState;
  const me = players.find((p) => p.id === playerId);
  const [draft, setDraft] = useState(me?.name ?? "");
  const hostId = players.find((p) => p.isHost)?.id ?? players[0]?.id;
  const isHost = hostId === playerId;
  const canStart = players.length >= 2;
  const plain = (s: string) => capitalize(s.toLowerCase());

  return (
    <div className="page min-h-dynamic-screen">
      <PageBar music={musicControls} settings={gameState.settings} start={<button type="button" className="icon-btn" onClick={onLeave}><ArrowLeft size={22} className="flip-rtl" aria-hidden="true" />{t.game.leave}</button>} />
      <main className="wait-main">
        <section className="panel wait-invite">
          <button type="button" className="qr" onClick={() => setBigQr(true)} aria-label={t.waiting.clickToEnlarge} title={t.waiting.clickToEnlarge}><RoomQrCode roomCode={gameState.id} size={132} /></button>
          <div>
            <h1 className="sign" dir="ltr">{gameState.id}</h1>
            <CopyLink code={gameState.id} />
            {gameState.isPublic && <p className="sheet-p" style={{ margin: "10px 0 0" }}><Globe size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px" }} /> {t.waiting.publicRoom}</p>}
          </div>
        </section>

        <section className="panel wait-players">
          <h2 style={{ display: "flex", justifyContent: "space-between" }}><span>{soc ? capitalize(t.socialist.players) : t.waiting.players}</span><span dir="ltr">{players.length}/6</span></h2>
          <ul>
            {players.map((p) => {
              const tag = p.isBot ? t.waiting.cpu : p.id === hostId ? plain(p.id === playerId ? t.waiting.youHost : t.waiting.host) : p.id === playerId ? plain(t.waiting.you) : "";
              const removeLabel = soc ? t.socialist.removePlayer : t.waiting.removePlayer;
              return (
                <li key={p.id}>
                  <span className="who">{p.isBot ? <Bot size={17} aria-hidden="true" /> : [...p.name][0]?.toUpperCase()}</span>
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><strong>{p.name}</strong> {tag && <span className="muted">{tag}</span>}</span>
                  {isHost && p.id !== hostId && onRemovePlayer && <button type="button" className="icon-btn" onClick={() => onRemovePlayer(p.id)} aria-label={`${removeLabel}: ${p.name}`} title={removeLabel}><X size={20} /></button>}
                </li>
              );
            })}
          </ul>
          {onUpdateName && (
            <label style={{ display: "block", marginTop: 12 }}>
              <span className="field-label">{t.lobby.yourName}</span>
              <input className="field" type="text" value={draft} maxLength={20} onChange={(e) => {
                setDraft(e.target.value);
                if (e.target.value.trim()) onUpdateName(e.target.value.trim());
              }} />
            </label>
          )}
          {isHost ? (
            <div className="wait-actions">
              <button type="button" className="btn btn-lg btn-secondary" disabled={players.length >= 6} onClick={onAddBot}><Plus size={19} aria-hidden="true" />{t.waiting.addBot}</button>
              <button type="button" className="btn btn-lg btn-primary" disabled={!canStart} onClick={onStartGame}>{canStart ? t.waiting.startGame : t.waiting.needMorePlayers}</button>
            </div>
          ) : <p className="sheet-p" style={{ margin: "14px 0 0" }}>{soc ? t.socialist.waitingForMore : t.waiting.waitingForMore}</p>}
        </section>

        <GameSettingsPanel isHost={isHost} settings={gameState.settings} onSettingsChange={onUpdateSettings} isPublic={!!gameState.isPublic} onPublicChange={onSetPublic} />
      </main>
      {bigQr && (
        <Sheet title={gameState.id} onClose={() => setBigQr(false)}>
          <div style={{ display: "grid", placeItems: "center", paddingBottom: 12 }}><RoomQrCode roomCode={gameState.id} size={Math.min(360, window.innerWidth - 48, window.innerHeight - 130)} /></div>
        </Sheet>
      )}
    </div>
  );
}
