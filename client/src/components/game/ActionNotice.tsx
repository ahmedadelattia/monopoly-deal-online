import { X } from "lucide-react";
import type { Card, ClientGameState, GameEvent, PropertyColor } from "../../types/game";
import { collectionFor, payerRows, type PayerStatus } from "../../utils/events";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { MiniCards } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { ACTION_CARD, cardsAtStake, eventText, isCharge } from "./rules";

interface NoticeData {
  /** Null while people are still answering. */
  id: GameEvent["id"] | null;
  title: string;
  color?: PropertyColor;
  rows: PayerStatus[];
  cards?: Card[];
  live: boolean;
}

function build(state: ClientGameState, me: string, text: ReturnType<typeof useCardText>): NoticeData | null {
  const x = text.t.table;
  const events = state.events ?? [];
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  const live = state.turn?.pendingAction;

  if (live) {
    const source = live.sourcePlayerId;
    if (isCharge(live)) {
      const found = collectionFor(state, source);
      const since = found ? events.slice(events.indexOf(found.charge) + 1) : [];
      return {
        id: null, live: true, color: live.color ?? found?.charge.color,
        title: source === me ? fmt(x.collecting, { n: live.amount ?? 0 }) : fmt(live.type === "birthday" ? x.evBirthday : live.type === "rent" ? x.evRent : x.evDebt, {
          name: nameOf(source), n: live.amount ?? 0, target: nameOf(live.targetPlayerIds[0]),
        }),
        rows: payerRows(state, source, since, found?.charge),
      };
    }
    const start = events.map((e) => e.kind === "played" && e.actorId === source).lastIndexOf(true);
    const { wanted } = cardsAtStake(state);
    return {
      id: null, live: true, title: `${nameOf(source)}: ${text.type(ACTION_CARD[live.type])}`,
      rows: payerRows(state, source, start < 0 ? [] : events.slice(start + 1)), cards: wanted,
    };
  }

  // Afterwards: the newest thing that moved cards to or from this player.
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (events.slice(i).filter((z) => z.kind === "turnStarted").length > 1) return null;
    const steal = e.kind === "slyDeal" || e.kind === "forceDeal" || e.kind === "dealBreaker";
    if (steal && (e.actorId === me || e.targetId === me)) {
      return { id: e.id, live: false, title: eventText(e, state.players, text), rows: [], cards: e.cards };
    }
    if (e.actorId === me && ["rentCharged", "debtCharged", "birthday"].includes(e.kind)) {
      const rows = payerRows(state, me, events.slice(i + 1), e);
      const total = rows.reduce((sum, r) => sum + (r.amount ?? 0), 0);
      if (rows.length === 0) return null;
      return { id: e.id, live: false, title: fmt(x.received, { n: total }), color: e.color, rows };
    }
  }
  return null;
}

/** Who owes what, who is still deciding, and what arrived. Stays up after
 *  the last answer until the player closes it. */
export function ActionNotice({ state, playerId, dismissed, onDismiss }: {
  state: ClientGameState;
  playerId: string;
  dismissed: GameEvent["id"] | null;
  onDismiss: (id: GameEvent["id"]) => void;
}) {
  const text = useCardText();
  const x = text.t.table;
  const data = build(state, playerId, text);
  if (!data || (!data.live && data.id === dismissed)) return null;
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? "";
  const statusText = (r: PayerStatus) =>
    r.status === "paid" ? (r.amount ? fmt(x.paid, { n: r.amount }) : x.nothingToPay)
      : r.status === "saidNo" ? x.saidNo
        : r.status === "choosing" ? x.choosing
          : data.cards ? x.answered : x.nothingToPay;

  return (
    <section className="notice notice-pos" aria-live="polite">
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 4px 4px 12px", minHeight: 48 }}>
        <h3 style={{ flex: 1 }}>{data.title}</h3>
        {data.color && <ColorTag color={data.color} />}
        {!data.live && (
          <button type="button" className="icon-btn" aria-label={text.t.ui.close} onClick={() => data.id !== null && onDismiss(data.id)}><X size={22} /></button>
        )}
      </div>
      <div className="scroll-y">
        {!!data.cards?.length && <div className="notice-row"><MiniCards cards={data.cards} /></div>}
        {data.rows.map((r) => (
          <div key={r.playerId} className="notice-row" data-status={r.status}>
            <strong style={{ minWidth: 84 }}>{nameOf(r.playerId)}</strong>
            <span style={{ fontWeight: 600, color: r.status === "paid" ? "var(--good)" : r.status === "saidNo" ? "var(--danger)" : "var(--ink-2)" }}>
              {statusText(r)}
            </span>
            {r.status === "choosing" && <span className="dots" aria-hidden="true"><i /><i /><i /></span>}
            {!!r.cards?.length && <MiniCards cards={r.cards} />}
          </div>
        ))}
      </div>
    </section>
  );
}
