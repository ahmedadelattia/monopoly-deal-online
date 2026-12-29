import type { ReactNode } from "react";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";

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
  | { kind: "waiting"; names: string[] }
  | { kind: "theirs"; name: string }
  | { kind: "mine"; left: number; total: number }
  | { kind: "over"; left: number; total: number; count: number; max: number }
  | { kind: "discard"; excess: number; chosen: number };

/** The one place that says whose move it is and what they may do. */
export function StatusStrip({ view, seconds, multiplier, onEndTurn, onDiscard, onBack }: {
  view: TurnView;
  seconds: number | null;
  multiplier: number;
  onEndTurn: () => void;
  onDiscard: () => void;
  /** Absent when discarding can no longer be put off. */
  onBack?: () => void;
}) {
  const { t } = useCardText();
  const x = t.table;
  const playsText = (n: number) => (n === 0 ? x.noPlaysLeft : n === 1 ? x.playsLeftOne : fmt(x.playsLeft, { n }));
  let title: ReactNode;
  let detail: ReactNode = null;
  let actions: ReactNode = null;

  if (view.kind === "waiting") {
    title = fmt(x.waitingFor, { names: view.names.join(", ") });
  } else if (view.kind === "theirs") {
    title = fmt(x.isPlaying, { name: view.name });
  } else if (view.kind === "discard") {
    title = fmt(x.chooseDiscard, { n: view.excess });
    detail = onBack
      ? fmt(x.chosen, { n: view.chosen, total: view.excess })
      : `${fmt(x.forcedDiscard, { n: view.excess })} ${fmt(x.chosen, { n: view.chosen, total: view.excess })}`;
    actions = (
      <>
        {onBack && <button type="button" className="btn btn-secondary" onClick={onBack}>{x.keepPlaying}</button>}
        <button type="button" className="btn btn-primary" disabled={view.chosen !== view.excess} onClick={onDiscard}>
          {fmt(x.discardN, { n: view.excess })}
        </button>
      </>
    );
  } else {
    const over = view.kind === "over";
    title = over ? fmt(x.overLimit, { n: view.count, max: view.max }) : t.game.yourTurn;
    detail = over
      ? fmt(x.overLimitHint, { n: view.left })
      : <><Plays left={view.left} total={view.total} /> {playsText(view.left)}</>;
    actions = <button type="button" className="btn btn-primary" onClick={onEndTurn}>{t.game.endTurn}</button>;
  }

  const alert = view.kind === "over" || view.kind === "discard";
  return (
    <div className={`status t-status on-lot${alert ? " alert" : ""}`} data-view={view.kind}>
      <div className="status-text" role="status">
        <strong className="sign">{title}{multiplier > 1 && <span className="tag tag-warn" style={{ marginInlineStart: 8 }}>×{multiplier}</span>}</strong>
        {detail && <span>{detail}</span>}
      </div>
      {seconds !== null && <Clock seconds={seconds} />}
      {actions && <div className="status-actions">{actions}</div>}
    </div>
  );
}
