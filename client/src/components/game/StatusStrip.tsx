import type { ReactNode } from "react";
import { Menu } from "lucide-react";
import { useCardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { textWidth, useFontVersion } from "../../utils/fit-text";
import { FitText } from "../cards/FitText";

export function Plays({ left, total }: { left: number; total: number }) {
  return (
    <span className="plays" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < left ? "left" : ""} />)}
    </span>
  );
}

/** Seconds left to act. */
export const Clock = ({ seconds }: { seconds: number }) => (
  <span className={`clock${seconds <= 5 ? " low" : ""}`} role="timer" aria-label={`${seconds}`}>{seconds}</span>
);

export type TurnView =
  | { kind: "waiting"; names: string[]; why?: string }
  /** It is this person who owes an answer. */
  | { kind: "answer"; title: string }
  | { kind: "theirs"; name: string }
  /** A card has to be given away before anything else. */
  | { kind: "repay"; names: string[]; left: number; total: number; picked?: boolean }
  | { kind: "mine"; left: number; total: number }
  | { kind: "over"; left: number; total: number; count: number; max: number }
  | { kind: "discard"; excess: number; chosen: number; left: number };

/** The one place that says whose move it is and what they may do. While this
 *  person holds too many cards it has a second row, for the rule and then for
 *  the buttons. */
export function StatusStrip({ view, width, seconds, multiplier, badge, more, inline, receipt, aside, onEndTurn, onDiscard, onBack, onMenu }: {
  view: TurnView;
  width: number;
  seconds: number | null;
  multiplier: number;
  /** For example that this person is only watching. */
  badge?: string;
  /** Height the second row has. */
  more: number;
  /** A road as wide as the screen has room for everything in one row. */
  inline?: boolean;
  /** What the last charge came to. For as long as it is there it has the
   *  second row. */
  receipt?: ReactNode;
  /** Something to press before the clock. */
  aside?: ReactNode;
  onEndTurn: () => void;
  onDiscard: () => void;
  /** Absent when discarding can no longer be put off. */
  onBack?: () => void;
  onMenu: () => void;
}) {
  const { t } = useCardText();
  const x = t.table;
  useFontVersion();
  const playsText = (n: number) => (n === 0 ? x.noPlaysLeft : n === 1 ? x.playsLeftOne : fmt(x.playsLeft, { n }));
  let title: string;
  let detail = badge ?? "";
  let hint = "";
  let pips: ReactNode = null;
  let main: { label: string; act: () => void; off?: boolean; next?: boolean } | null = null;

  if (view.kind === "waiting") {
    title = fmt(x.waitingFor, { names: view.names.join(comma()) });
    detail = view.why || detail;
  } else if (view.kind === "repay") {
    title = fmt(t.modes.repayTitle, { names: view.names.join(comma()) });
    detail = playsText(view.left);
    pips = <Plays left={view.left} total={view.total} />;
    hint = view.picked ? "" : t.modes.repayHint;
  }
  else if (view.kind === "answer") title = view.title;
  else if (view.kind === "theirs") title = fmt(x.isPlaying, { name: view.name });
  else if (view.kind === "discard") {
    title = fmt(x.chooseDiscard, { n: view.excess });
    detail = `${view.left || !inline ? "" : `${fmt(x.forcedDiscard, { n: view.excess })} `}${fmt(x.chosen, { n: view.chosen, total: view.excess })}`;
    main = { label: fmt(x.discardN, { n: view.excess }), act: onDiscard, off: view.chosen !== view.excess };
  } else {
    const over = view.kind === "over";
    const spent = view.left === 0;
    title = over ? fmt(x.overLimit, { n: view.count, max: view.max }) : spent ? x.noPlaysLeft : t.game.yourTurn;
    detail = spent && !over ? t.game.yourTurn : playsText(view.left);
    pips = <Plays left={view.left} total={view.total} />;
    if (over) hint = spent ? fmt(x.overDone, { n: view.count - view.max, end: t.game.endTurn }) : fmt(x.overLimitHint, { n: view.left });
    main = { label: t.game.endTurn, act: onEndTurn, next: spent };
  }

  // The words get whatever the buttons leave.
  const twoRows = view.kind === "discard" && !!onBack && !inline;
  const small = width < 400;
  const button = main && !twoRows ? Math.min(width * 0.36, textWidth(main.label, small ? 16 : 17) + 32) : 0;
  const pipRoom = pips ? 15 * (view as { total: number }).total + 4 : 0;
  const room = inline ? width * 0.3 : Math.max(56, width - 64 - (seconds !== null ? 48 : 0) - (button ? button + 8 : 0) - (multiplier > 1 ? 44 : 0) - (aside ? 130 : 0));
  return (
    <div className="status" data-view={view.kind} data-inline={inline || undefined} data-receipt={(!!receipt && view.kind !== "discard") || undefined}>
      <button type="button" className="icon-btn" onClick={onMenu} aria-label={x.menu} title={x.menu}><Menu size={24} /></button>
      <div className="status-text" role="status">
        <strong><FitText font="--font-sign" align="start" width={room} height={detail ? 27 : 46} max={25} min={12} maxLines={detail ? 1 : 2}>{title}</FitText></strong>
        {detail && <span>{pips}<FitText font="--font-ui" align="start" weight={600} width={room - pipRoom} height={pips ? 19 : 30} max={15} min={10.5} maxLines={pips ? 1 : 2}>{detail}</FitText></span>}
        {receipt && view.kind !== "discard" ? <span className="status-hint status-receipt">{receipt}</span> : hint && <span className="status-hint"><FitText font="--font-ui" weight={600} width={inline ? width * 0.32 : width - 20} height={inline ? 44 : more - 5} max={16} min={10.5} maxLines={2}>{hint}</FitText></span>}
      </div>
      {multiplier > 1 && <span className="tag tag-warn">x{multiplier}</span>}
      {aside}
      {seconds !== null && <Clock seconds={seconds} />}
      {main && (
        <div className="status-actions">
          {onBack && view.kind === "discard" && <button type="button" className="btn btn-secondary" onClick={onBack}>{view.left ? x.keepPlaying : t.common.back}</button>}
          <button type="button" className="btn btn-primary" data-next={main.next || undefined} style={button ? { width: button, paddingInline: 6, fontSize: small ? 16 : 17 } : undefined} disabled={main.off} onClick={main.act}>{main.label}</button>
        </div>
      )}
    </div>
  );
}
