import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Globe, Plus, X } from "lucide-react";
import { maxPlayersFor, type ClientGameState, type GameSettings } from "../../types/game";
import { useI18n } from "../../i18n";
import { capitalize } from "../../i18n/format";
import { useGameStore } from "../../hooks/useGameStore";
import { copyToClipboard, getJoinUrl } from "../../utils/room-link";
import { FitText } from "../cards/FitText";
import { House } from "../town/House";
import { lookOf } from "../town/looks";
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
  const most = maxPlayersFor(gameState.settings);
  const canStart = players.length >= 2;
  // Three houses to a row on phones, six from tablets up.
  const nameRoom = window.innerWidth < 760 ? (Math.min(860, window.innerWidth - 24) - 16) / 3 * 0.9 - 8 : (Math.min(860, window.innerWidth - 24) - 40) / 6 * 0.9 - 8;
  const plain = (s: string) => capitalize(s.toLowerCase());

  return (
    <div className="page min-h-dynamic-screen">
      <PageBar music={musicControls} settings={gameState.settings} start={<button type="button" className="icon-btn" onClick={onLeave}><ArrowLeft size={22} className="flip-rtl" aria-hidden="true" />{t.game.leave}</button>} />
      <div className="wait-top">
        <section className="panel wait-invite">
          <button type="button" className="qr" onClick={() => setBigQr(true)} aria-label={t.waiting.clickToEnlarge} title={t.waiting.clickToEnlarge}><RoomQrCode roomCode={gameState.id} size={126} /></button>
          <div>
            <h1 dir="ltr">{gameState.id}</h1>
            <CopyLink code={gameState.id} />
            {gameState.isPublic && <p className="sheet-p" style={{ margin: "10px 0 0" }}><Globe size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px" }} /> {t.waiting.publicRoom}</p>}
          </div>
        </section>
        <ul className="neighbors" aria-label={`${soc ? capitalize(t.socialist.players) : t.waiting.players} ${players.length}/${most}`}>
          {players.map((p) => {
            const role = p.isBot ? t.waiting.cpu : p.id === hostId ? plain(p.id === playerId ? t.waiting.youHost : t.waiting.host) : p.id === playerId ? plain(t.waiting.you) : "";
            const removeLabel = soc ? t.socialist.removePlayer : t.waiting.removePlayer;
            return (
              <li key={p.id}>
                <House look={lookOf(players, p.id)}>
                  <FitText font="--font-sign" width={nameRoom} height={34} max={27} min={12} maxLines={2}>{p.name}</FitText>
                  <span className="role">{role}</span>
                  {isHost && p.id !== hostId && onRemovePlayer && <button type="button" className="icon-btn" onClick={() => onRemovePlayer(p.id)} aria-label={`${removeLabel}: ${p.name}`} title={removeLabel}><X size={19} /></button>}
                </House>
              </li>
            );
          })}
          {players.length < most && <li>{isHost
            ? <button type="button" className="plot" onClick={onAddBot}><span><Plus size={22} aria-hidden="true" style={{ display: "block", margin: "0 auto" }} />{t.waiting.addBot}</span></button>
            : <span className="plot">{players.length}/{most}</span>}</li>}
        </ul>
      </div>
      <div className="town-road" aria-hidden="true" />
      <main className="grass wait-lot">
        <div className="wait-main">
          <div>
            {isHost
              ? <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!canStart} onClick={onStartGame}>{canStart ? t.waiting.startGame : t.waiting.needMorePlayers}</button>
              : <p style={{ margin: 0, fontWeight: 600, fontSize: 18 }}>{soc ? t.socialist.waitingForMore : t.waiting.waitingForMore}</p>}
            {onUpdateName && (
              <label className="panel" style={{ display: "block" }}>
                <span className="field-label">{t.lobby.yourName}</span>
                <input className="field" type="text" value={draft} maxLength={20} onChange={(e) => {
                  setDraft(e.target.value);
                  if (e.target.value.trim()) onUpdateName(e.target.value.trim());
                }} />
              </label>
            )}
          </div>
          <GameSettingsPanel isHost={isHost} settings={gameState.settings} players={players.length} onSettingsChange={onUpdateSettings} isPublic={!!gameState.isPublic} onPublicChange={onSetPublic} />
        </div>
      </main>
      {bigQr && (
        <Sheet title={gameState.id} onClose={() => setBigQr(false)}>
          <div style={{ display: "grid", placeItems: "center", paddingBottom: 12 }}><RoomQrCode roomCode={gameState.id} size={Math.min(360, window.innerWidth - 48, window.innerHeight - 130)} /></div>
        </Sheet>
      )}
    </div>
  );
}
