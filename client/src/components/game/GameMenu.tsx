import { useState } from "react";
import { BookOpen, Flag, LogOut, Settings, Wrench } from "lucide-react";
import type { ClientGameState } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { Sheet } from "../common/Sheet";
import { EventLog, Piles } from "./EventLog";

/** Everything that is not part of a move: what happened, rules, settings and
 *  the way out. */
export function GameMenu({ state, onClose, onRules, onSettings, onResign, onLeave, onDev }: {
  state: ClientGameState;
  onClose: () => void;
  onRules: () => void;
  onSettings: () => void;
  onResign?: () => void;
  onLeave?: () => void;
  onDev?: () => void;
}) {
  const { t } = useCardText();
  const [asking, setAsking] = useState(false);
  if (asking && onResign) {
    return (
      <Sheet title={t.game.resignConfirm} onClose={() => setAsking(false)} footer={
        <div className="foot-row">
          <button type="button" className="btn btn-lg btn-block btn-secondary" onClick={() => setAsking(false)}>{t.common.cancel}</button>
          <button type="button" className="btn btn-lg btn-block btn-danger" onClick={() => { onClose(); onResign(); }}>{t.game.resign}</button>
        </div>
      }>
        <p className="sheet-p">{t.game.resignDescription}</p>
      </Sheet>
    );
  }
  const item = (icon: React.ReactNode, label: string, act: () => void, danger = false) => (
    <button type="button" className={`btn ${danger ? "btn-danger" : "btn-secondary"}`} onClick={act}>{icon}{label}</button>
  );
  return (
    <Sheet title={t.table.menu} aside={<span className="sign menu-code" dir="ltr">{state.id}</span>} onClose={onClose}>
      <div className="menu-items">
        {item(<BookOpen size={20} aria-hidden="true" />, t.common.gameRules, onRules)}
        {item(<Settings size={20} aria-hidden="true" />, t.settings.title, onSettings)}
        {onResign && item(<Flag size={20} aria-hidden="true" />, t.game.resign, () => setAsking(true), true)}
        {onLeave && item(<LogOut size={20} aria-hidden="true" />, t.game.leave, onLeave)}
        {onDev && item(<Wrench size={20} aria-hidden="true" />, t.game.dev, onDev)}
      </div>
      <h3 className="sheet-h">{t.table.log}</h3>
      <EventLog state={state} />
      <hr className="rule" style={{ marginBottom: 14 }} />
      <Piles state={state} />
    </Sheet>
  );
}
