import { mustAnswer, type Card, type ClientGameState, type PropertyColor } from "../../types/game";
import { collectionFor, payerRows, type PayerStatus } from "../../utils/events";
import { useCardText, type CardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { MiniCards } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { HouseMark } from "../town/House";
import { lookOf } from "../town/looks";
import { Clock } from "./StatusStrip";
import { cardOf, cardsAtStake, isCharge, rentSum } from "./rules";

interface Request {
  title: string;
  color?: PropertyColor;
  rows: PayerStatus[];
  cards?: Card[];
  /** How the sum came about. */
  sum?: string;
  steal?: boolean;
  /** The player whose card was stopped may answer that. */
  answers?: string;
}

/** What is being asked right now and how each person has answered so far. */
function openRequest(state: ClientGameState, me: string, text: CardText): Request | null {
  const x = text.t.table;
  const live = state.turn?.pendingAction;
  if (!live) return null;
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  const source = live.sourcePlayerId;
  const answers = mustAnswer(live, source) ? fmt(text.t.modes.answersNo, { name: nameOf(source) }) : undefined;
  if (isCharge(live)) {
    const found = collectionFor(state, source);
    const since = found ? state.events.slice(state.events.indexOf(found.charge) + 1) : [];
    return {
      answers, sum: rentSum(live.parts, live.amount ?? 0, text),
      color: live.color ?? found?.charge.color,
      title: source === me ? fmt(x.collecting, { n: live.amount ?? 0 }) : fmt(live.type === "birthday" ? x.evBirthday : live.type === "rent" ? x.evRent : live.type === "yoink" ? text.t.modes.playsOn : x.evDebt, {
        name: nameOf(source), n: live.amount ?? 0, target: nameOf(live.targetPlayerIds[0]), card: text.type(cardOf(live)),
      }),
      rows: payerRows(state, source, since, found?.charge),
    };
  }
  const start = state.events.map((e) => e.kind === "played" && e.actorId === source).lastIndexOf(true);
  return {
    steal: true, answers,
    title: fmt(live.targetPlayerIds.length === 1 ? text.t.modes.playsOn : text.t.modes.plays, { name: nameOf(source), card: text.type(cardOf(live)), target: nameOf(live.targetPlayerIds[0]) }),
    rows: payerRows(state, source, start < 0 ? [] : state.events.slice(start + 1)), cards: cardsAtStake(state).wanted,
  };
}

/** Rent, debts, birthdays and steals while they are still being answered. It
 *  closes by itself; the log keeps the result. */
export function RequestBoard({ state, playerId, seconds }: {
  state: ClientGameState;
  playerId: string;
  seconds?: number | null;
}) {
  const text = useCardText();
  const x = text.t.table;
  const data = openRequest(state, playerId, text);
  if (!data) return null;
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? "";
  const statusText = (r: PayerStatus) =>
    r.status === "paid" ? [r.amount ? fmt(x.paid, { n: r.amount }) : r.debt ? "" : x.nothingToPay, r.debt && text.t.modes.chip].filter(Boolean).join(" + ")
      : r.status === "saidNo" ? x.saidNo
        : r.status === "choosing" ? x.choosing
          : data.steal ? x.answered : x.nothingToPay;

  return (
    <section className="request" aria-live="polite">
      <div className="request-head">
        <h3>{data.title}</h3>
        {data.color && <ColorTag color={data.color} />}
        {seconds != null && <Clock seconds={seconds} />}
      </div>
      {data.sum && <p className="request-sum">{data.sum}</p>}
      <div className="scroll-y request-rows">
        {!!data.cards?.length && <div className="request-row"><MiniCards cards={data.cards} /></div>}
        {data.rows.map((r) => (
          <div key={r.playerId} className="request-row" data-status={r.status}>
            <HouseMark look={lookOf(state.players, r.playerId)} size={26} />
            <strong>{nameOf(r.playerId)}</strong>
            <span className="request-status">
              {statusText(r)}
              {r.status === "choosing" && <span className="dots" aria-hidden="true"><i /><i /><i /></span>}
            </span>
            {!!r.cards?.length && <MiniCards cards={r.cards} />}
          </div>
        ))}
        {data.answers && <div className="request-row"><strong>{data.answers}</strong><span className="request-status"><span className="dots" aria-hidden="true"><i /><i /><i /></span></span></div>}
      </div>
    </section>
  );
}
