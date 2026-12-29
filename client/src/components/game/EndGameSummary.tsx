import { Coffee, RotateCcw, Share2 } from "lucide-react";
import {
  PROPERTY_COLOR_HEX, bankTotal, completeSetCount, isSetComplete,
  type ClientPlayer, type GameSettings,
} from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { quipForRank, sortPlayersByRank } from "../../utils/endGameQuips";
import { COFFEE_URL } from "../common/links";
import { House, HouseMark } from "../town/House";
import { lookOf } from "../town/looks";
import { SetStack } from "./Pile";

const PAPER = Object.values(PROPERTY_COLOR_HEX).slice(0, 8);

/** Paper falling once along both sides, behind the words. Positions come from a fixed
 *  sequence so a re-render never reshuffles them. */
function Confetti() {
  return (
    <div className="confetti" aria-hidden="true" style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
      {Array.from({ length: 44 }, (_, i) => {
        const r = (n: number) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
        return (
          <i key={i} style={{
            position: "absolute", left: `${i % 2 ? r(1) * 13 : 86 + r(1) * 13}%`, top: 0, width: 7 + r(2) * 8, height: 10 + r(3) * 8,
            background: PAPER[i % PAPER.length], transform: "translateY(-12vh)",
            animation: `confetti-drift ${3 + r(4) * 3}s linear ${r(5) * 2.5}s 2 both`, ["--r0" as string]: `${r(6) * 360}deg`,
          }} />
        );
      })}
    </div>
  );
}

export function EndGameSummary({ players, winnerId, currentPlayerId, settings, gameSeed, gameStartedAt, sessionStats, onRematch, onReturnToLobby, onGoHome, onShare }: {
  players: ClientPlayer[];
  winnerId: string | null;
  currentPlayerId: string;
  settings: GameSettings;
  /** Changes every game so the end-screen lines vary. */
  gameSeed: string | number;
  gameStartedAt?: number;
  sessionStats?: { wins: number; losses: number; streak: number; gamesPlayed: number };
  onRematch?: () => void;
  onReturnToLobby?: () => void;
  onGoHome?: () => void;
  onShare?: () => void;
}) {
  const { t } = useCardText();
  const f = t.finished;
  const ranked = sortPlayersByRank(players, winnerId);
  const winner = ranked[0];
  if (!winner) return null;
  const won = winner.id === currentPlayerId;
  const host = players.find((p) => p.isHost) ?? players[0];

  return (
    <div className="page min-h-dynamic-screen end" data-started={gameStartedAt}>
      <Confetti />
      <header className="end-hero">
        <h1>{won ? f.youWin : fmt(t.table.evWon, { name: winner.name })}</h1>
        <p><q dir="auto">{quipForRank(1, won, winner.id, gameSeed)}</q></p>
        <House look={lookOf(players, winner.id)} roof={64}>
          <span className="end-sets">{winner.properties.filter(isSetComplete).map((s, i) => <SetStack key={i} set={s} width={92} column={112} named />)}</span>
        </House>
      </header>
      <div className="town-road" aria-hidden="true" />
      <main className="grass"><div className="page-main" style={{ maxWidth: 900 }}>
        <h2 className="sign" style={{ margin: "0 0 10px", fontSize: 30, lineHeight: 1 }}>{f.finalStandings}</h2>
        <ol className="panel standings">
          {ranked.map((p, i) => (
            <li key={p.id}>
              <span className="sign rank">{i + 1}</span>
              <HouseMark look={lookOf(players, p.id)} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{p.name}</strong>
                <div className="room-facts" style={{ marginTop: 0 }}>
                  <span>{fmt(t.table.setsProgress, { n: completeSetCount(p, settings.allowDuplicateSets), max: settings.setsToWin })}</span>
                  <span>{f.bank}: <span dir="ltr">{bankTotal(p)}M</span></span>
                </div>
                <p className="muted" style={{ margin: "2px 0 0" }}><q dir="auto">{quipForRank(i + 1, p.id === currentPlayerId, p.id, gameSeed)}</q></p>
                {i > 0 && p.properties.length > 0 && (
                  <div className="end-loose">{p.properties.map((s, n) => <SetStack key={n} set={s} width={118} style="compact" />)}</div>
                )}
              </div>
            </li>
          ))}
        </ol>
        {sessionStats && sessionStats.gamesPlayed > 0 && (
          <p style={{ marginTop: 14 }}>{f.wins}: {sessionStats.wins}, {f.losses}: {sessionStats.losses}{sessionStats.streak > 1 && `, ${f.streak}: ${sessionStats.streak}`}</p>
        )}
        <p style={{ marginTop: 14 }}><a className="link" href={COFFEE_URL} target="_blank" rel="noopener noreferrer"><Coffee size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px" }} /> {f.coffee}</a></p>
      </div></main>
      {(onRematch || onGoHome) && (
        <footer className="end-actions on-lot">
          {!onRematch && <p>{fmt(t.table.hostRestarts, { name: host.name })}</p>}
          {onRematch && <button type="button" className="btn btn-lg btn-primary" onClick={onRematch}><RotateCcw size={19} aria-hidden="true" />{f.rematch}</button>}
          {onShare && <button type="button" className="btn btn-lg btn-secondary" onClick={onShare}><Share2 size={19} aria-hidden="true" />{f.share}</button>}
          {onReturnToLobby && <button type="button" className="btn btn-lg btn-secondary" onClick={onReturnToLobby}>{f.changePlayers}</button>}
          {onGoHome && <button type="button" className="btn btn-lg btn-secondary" onClick={onGoHome}>{f.leave}</button>}
        </footer>
      )}
    </div>
  );
}
