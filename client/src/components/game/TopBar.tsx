import { useState } from "react";
import { BookOpen, Eye, Flag, History, LogOut, Settings, Wrench } from "lucide-react";
import { useCardText } from "../../utils/card-text";
import { Sheet } from "../common/Sheet";

export function TopBar({ roomCode, deckCount, isSpectating, onLog, onRules, onSettings, onResign, onLeave, onDev }: {
  roomCode: string;
  deckCount: number;
  isSpectating: boolean;
  onLog?: () => void;
  onRules: () => void;
  onSettings: () => void;
  onResign?: () => void;
  onLeave?: () => void;
  onDev?: () => void;
}) {
  const { t } = useCardText();
  const [asking, setAsking] = useState(false);
  return (
    <header className="topbar t-top on-shell">
      <span className="sign" style={{ fontSize: 20 }} dir="ltr">{roomCode}</span>
      {isSpectating && <span className="tag tag-warn" style={{ marginInlineStart: 8 }}><Eye size={15} aria-hidden="true" />{t.spectate.badge}</span>}
      <span style={{ marginInlineStart: 12, fontSize: 14, color: "var(--shell-ink-2)" }}>{t.game.deck}: {deckCount}</span>
      <span style={{ flex: 1 }} />
      {onDev && <button type="button" className="icon-btn" onClick={onDev} aria-label={t.game.dev}><Wrench size={20} /></button>}
      {onLog && <button type="button" className="icon-btn" onClick={onLog} aria-label={t.table.log} title={t.table.log}><History size={22} /></button>}
      <button type="button" className="icon-btn" onClick={onRules} aria-label={t.common.gameRules} title={t.common.gameRules}><BookOpen size={21} /></button>
      <button type="button" className="icon-btn" onClick={onSettings} aria-label={t.settings.title} title={t.settings.title}><Settings size={21} /></button>
      {onResign && <button type="button" className="icon-btn" onClick={() => setAsking(true)} aria-label={t.game.resign} title={t.game.resign}><Flag size={21} /></button>}
      {onLeave && <button type="button" className="icon-btn" onClick={onLeave} aria-label={t.game.leave} title={t.game.leave}><LogOut size={21} /></button>}
      {asking && onResign && (
        <Sheet title={t.game.resignConfirm} onClose={() => setAsking(false)} footer={
          <div className="foot-row">
            <button type="button" className="btn btn-lg btn-block btn-secondary" onClick={() => setAsking(false)}>{t.common.cancel}</button>
            <button type="button" className="btn btn-lg btn-block btn-danger" onClick={() => { setAsking(false); onResign(); }}>{t.game.resign}</button>
          </div>
        }>
          <p className="sheet-p">{t.game.resignDescription}</p>
        </Sheet>
      )}
    </header>
  );
}
