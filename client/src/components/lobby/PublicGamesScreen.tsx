import { ArrowLeft, Bot, Eye, Timer, Users } from "lucide-react";
import { GamePhase, isNoMercy, type PublicRoomSummary } from "../../types/game";
import { useI18n } from "../../i18n";
import { fmt } from "../../i18n/format";
import { Town } from "../town/Town";
import { PageBar, type MusicProps } from "../common/PageBar";

export function PublicGamesScreen({ rooms, onJoin, onSpectate, onBack, musicControls }: {
  rooms: PublicRoomSummary[] | null;
  onJoin: (code: string) => void;
  onSpectate: (code: string) => void;
  onBack: () => void;
  musicControls?: MusicProps;
}) {
  const t = useI18n((s) => s.t);
  return (
    <div className="page min-h-dynamic-screen">
      <PageBar music={musicControls} start={<button type="button" className="icon-btn" onClick={onBack}><ArrowLeft size={22} className="flip-rtl" aria-hidden="true" />{t.lobby.back}</button>} />
      <main className="page-main">
        <h1>{t.lobby.publicGames}</h1>
        <p>{t.lobby.publicGamesSubtitle}</p>
        <div className="panel" style={{ marginTop: 16 }}>
          {!rooms || rooms.length === 0 ? (
            <div style={{ padding: "32px 20px" }}>
              <h2>{t.lobby.noPublicGames}</h2>
              <p className="sheet-p" style={{ margin: "6px 0 0" }}>{t.lobby.noPublicGamesHint}</p>
            </div>
          ) : rooms.map((r) => <Room key={r.roomCode} room={r} onJoin={onJoin} onSpectate={onSpectate} />)}
        </div>
      </main>
      <Town />
      <div className="grass" style={{ height: 40 }} />
    </div>
  );
}

function Room({ room, onJoin, onSpectate }: { room: PublicRoomSummary; onJoin: (code: string) => void; onSpectate: (code: string) => void }) {
  const t = useI18n((s) => s.t);
  const started = room.phase === GamePhase.Playing;
  const full = !room.joinable && !started;
  const status = started ? t.lobby.inProgress : full ? t.lobby.full : room.phase === GamePhase.Finished ? t.finished.gameOver : t.lobby.waitingForPlayers;
  return (
    <div className="room-row">
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong className="sign" style={{ fontSize: 23, lineHeight: 1.1, overflowWrap: "anywhere" }}>{room.hostName}</strong>
        <div className="room-facts">
          <span style={{ fontWeight: 600 }}>{status}</span>
          <span><Users size={16} aria-label={t.waiting.players} /> {room.playerCount}/{room.maxPlayers}</span>
          {room.botCount > 0 && <span><Bot size={16} aria-label={t.waiting.cpu} /> {room.botCount}</span>}
          {room.settings.turnTimer > 0 && <span><Timer size={16} aria-label={t.gameSettings.turnTimer} /> {room.settings.turnTimer}s</span>}
          {isNoMercy(room.settings) && <span className="tag">No Mercy</span>}
          <span>{t.gameSettings.setsToWin}: {room.settings.setsToWin}</span>
          <span>{t.gameSettings.movesPerTurn}: {room.settings.movesPerTurn}</span>
          {room.spectatorCount > 0 && <span><Eye size={16} aria-label={fmt(t.spectate.badge)} /> {room.spectatorCount}</span>}
        </div>
      </div>
      {started
        ? <button type="button" className="btn btn-secondary" onClick={() => onSpectate(room.roomCode)}>{t.lobby.spectate}</button>
        : <button type="button" className="btn btn-primary" disabled={full} onClick={() => onJoin(room.roomCode)}>{t.lobby.join}</button>}
    </div>
  );
}
