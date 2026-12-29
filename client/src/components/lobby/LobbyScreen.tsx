import { useState, type FormEvent } from "react";
import { Coffee, Globe, ScanLine } from "lucide-react";
import { CardType, PropertyColor, type Card } from "../../types/game";
import { useModalParam } from "../../hooks/useModalParam";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import { GameCard } from "../cards/GameCard";
import { MadeBy } from "../common/MadeBy";
import { PageBar, type MusicProps } from "../common/PageBar";
import { QrScannerModal } from "./QrScannerModal";

const SHOW: Card[] = [
  { id: "l1", type: CardType.Property, value: 4, name: "Boardwalk", colors: [PropertyColor.DarkBlue] },
  { id: "l2", type: CardType.RentDual, value: 1, name: "Rent", colors: [PropertyColor.Red, PropertyColor.Yellow] },
  { id: "l3", type: CardType.Money, value: 10, name: "10M" },
  { id: "l4", type: CardType.JustSayNo, value: 4, name: "Just Say No" },
  { id: "l5", type: CardType.Property, value: 3, name: "Marvin Gardens", colors: [PropertyColor.Yellow] },
];

export function LobbyScreen({ onCreateRoom, onJoinRoom, musicControls, onlineCount, publicRoomCount = 0, onBrowsePublicGames }: {
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  musicControls?: MusicProps;
  onlineCount?: number | null;
  publicRoomCount?: number;
  onBrowsePublicGames?: (name: string) => void;
}) {
  const t = useI18n((s) => s.t);
  const { playerName, useSocialistTheme: soc } = useGameStore();
  const [roomCode, setRoomCode] = useState("");
  const [name, setName] = useState(playerName ?? "");
  const { modal, open, close } = useModalParam();
  const trimmed = name.trim();
  const canJoin = roomCode.length === 6 && !!trimmed;
  const join = (e: FormEvent) => {
    e.preventDefault();
    if (canJoin) onJoinRoom(roomCode, trimmed);
  };

  return (
    <div className="page min-h-dynamic-screen lobby">
      <PageBar music={musicControls} />
      <main className="lobby-main">
        <section className="lobby-title">
          <h1>{soc ? t.socialist.title : t.lobby.title}</h1>
          <p>{soc ? t.socialist.subtitle : t.lobby.subtitle}</p>
          <div className="lobby-cards" aria-hidden="true">{SHOW.map((c) => <GameCard key={c.id} card={c} width={104} />)}</div>
        </section>
        <section className="panel lobby-panel">
          <label>
            <span className="field-label">{t.lobby.yourName}</span>
            <input className="field" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.lobby.enterName} maxLength={20} autoComplete="nickname" />
          </label>
          <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!trimmed} onClick={() => onCreateRoom(trimmed)}>{t.lobby.createRoom}</button>
          <hr className="rule" style={{ margin: 0 }} />
          <form onSubmit={join} className="join-row">
            <input
              className="field tabular" type="text" inputMode="numeric" maxLength={6} value={roomCode} aria-label={t.lobby.roomCodePlaceholder}
              onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, ""))} placeholder={t.lobby.roomCodePlaceholder}
            />
            <button type="button" className="btn btn-secondary" onClick={() => open("qr-scan")} aria-label={t.lobby.scanQrTitle} title={t.lobby.scanQrTitle}><ScanLine size={22} /></button>
            <button type="submit" className="btn btn-secondary" disabled={!canJoin}>{t.lobby.join}</button>
          </form>
          {onBrowsePublicGames && (
            <button type="button" className="btn btn-block btn-secondary" disabled={!trimmed} onClick={() => onBrowsePublicGames(trimmed)}>
              <Globe size={19} aria-hidden="true" />{t.lobby.findPublicGame}{publicRoomCount > 0 && ` (${publicRoomCount})`}
            </button>
          )}
          {!trimmed && <p className="sheet-p" style={{ margin: 0 }}>{t.lobby.nameRequiredToJoin}</p>}
        </section>
        <footer className="lobby-foot">
          {!!onlineCount && <span>{onlineCount} {onlineCount === 1 ? t.common.player : t.common.players} {t.common.online}</span>}
          <a className="link" href="https://buymeacoffee.com/alexwohlbruck" target="_blank" rel="noopener noreferrer"><Coffee size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px" }} /> {t.lobby.buyMeACoffee}</a>
          <MadeBy />
          <button type="button" className="link" onClick={() => open("credits")}>{t.lobby.credits}</button>
          <span>v{__APP_VERSION__}</span>
        </footer>
      </main>
      <QrScannerModal isOpen={modal === "qr-scan"} onClose={close} onCodeScanned={(code) => { setRoomCode(code); if (trimmed) onJoinRoom(code, trimmed); }} />
    </div>
  );
}
