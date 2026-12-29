import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { CardType, type Card, type ClientGameState } from "../../types/game";
import type { Delivery } from "../../utils/deliveries";
import { useCardText, type CardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { CardBack, GameCard } from "../cards/GameCard";
import { ChipArt } from "../cards/art";
import { ColorTag } from "../cards/ColorTag";
import { NoteCard } from "./Holdings";
import { Van } from "../town/Van";
import { lookOf } from "../town/looks";
import { ACTION_CARD, youSay } from "./rules";

function sentence(d: Delivery, me: string, nameOf: (id?: string) => string, text: CardText): string {
  const x = text.t.table;
  const m = text.t.modes;
  const count = d.parcels.reduce((sum, p) => sum + p.cards.length + (p.hidden ?? 0), 0);
  const from = d.parcels[0]?.playerId;
  const total = d.parcels.reduce((sum, p) => sum + p.amount, 0);
  const pick = (theirs: string, mine: string, other: string) =>
    d.toId === me ? fmt(mine, { name: nameOf(from), n: total })
      : from === me ? fmt(theirs, { name: nameOf(d.toId), n: total })
        : fmt(other, { name: nameOf(d.toId), target: nameOf(from), n: total });
  switch (d.kind) {
    case "payment":
      if (d.parcels.length > 1) return fmt(d.toId === me ? x.allPayYou : x.allPay, { name: nameOf(d.toId), n: total });
      return d.toId === me ? fmt(x.paysYou, { name: nameOf(from), n: total })
        : from === me ? fmt(x.youPay, { name: nameOf(d.toId), n: total })
          : fmt(x.evPaid, { name: nameOf(from), target: nameOf(d.toId), n: total });
    case "heist":
    case "marketCrash":
    case "superSlyDeal":
    case "toughLuck":
      if (!count) return fmt(m.evFoundNone, { name: nameOf(d.toId), target: nameOf(from) });
      if (count === 1) return pick(x.takesYours, x.youTake, x.evTook);
      return d.toId === me ? fmt(m.youTakeN, { n: count })
        : d.parcels.length === 1 && from === me ? fmt(m.takesNFromYou, { name: nameOf(d.toId), n: count }) : fmt(m.takesN, { name: nameOf(d.toId), n: count });
    case "debtTaken": return pick(m.takesYourChip, m.youTakeChip, m.evChip);
    case "debtRepaid": return d.toId === me ? fmt(m.repaysYou, { name: nameOf(from) }) : from === me ? fmt(m.youRepay, { name: nameOf(d.toId) }) : fmt(m.evRepaid, { name: nameOf(from), target: nameOf(d.toId) });
    case "unfairTrade": return pick(m.tradesWithYou, m.youTrade, m.evTrade);
    case "gaveAway": return d.fromId === me ? m.youGiveAway : fmt(m.givesAway, { name: nameOf(d.fromId) });
    case "nothing": return fmt(x.hasNothing, { name: d.parcels.map((p) => nameOf(p.playerId)).join(comma()) });
    case "slyDeal": return pick(x.takesYours, x.youTake, x.evTook);
    case "forceDeal": return pick(x.swapsYou, x.youSwap, x.evSwapped);
    case "dealBreaker": return pick(x.takesYourSet, x.youTakeSet, x.evTookSet);
    case "justSayNo":
      return from === me ? fmt(x.youSayNo, { name: nameOf(d.toId) })
        : d.toId === me ? fmt(x.saysNoYou, { name: nameOf(from) })
          : fmt(x.evSaidNo, { name: nameOf(from) });
  }
}

/** The card behind a scene, by name. */
const CAUSE: Partial<Record<Delivery["kind"], CardType>> = {
  slyDeal: CardType.SlyDeal, forceDeal: CardType.ForceDeal, dealBreaker: CardType.DealBreaker, heist: CardType.Heist, marketCrash: CardType.MarketCrash,
  superSlyDeal: CardType.SuperSlyDeal, toughLuck: CardType.ToughLuck, unfairTrade: CardType.UnfairTrade, debtTaken: CardType.ForcedDebt,
};
/** More than this from one person is counted and not shown. */
const MOST = 6;

/** Cards laid on the road: whole cards when they fit, tickets with the full
 *  names when there are more of them than that. */
function Load({ cards, room, big }: { cards: Card[]; room: number; big: number }) {
  if (cards.length * (big + 5) - 5 <= room) {
    return <span className="load">{cards.map((c) => <GameCard key={c.id} card={c} width={big} />)}</span>;
  }
  const cols = Math.max(1, Math.min(cards.length, Math.floor((room + 4) / 100)));
  const width = Math.min(132, Math.floor((room + 4) / cols) - 4);
  return (
    <span className="load tickets" style={{ gridTemplateColumns: `repeat(${cols}, ${width}px)` }}>
      {cards.map((c) => <GameCard key={c.id} card={c} width={width} form="compact" />)}
    </span>
  );
}

/** What one of several people sends: money as notes, the rest as tickets. */
function SmallLoad({ cards: all, room, most = MOST }: { cards: Card[]; room: number; most?: number }) {
  const cards = all.length > most ? all.slice(0, most - 1) : all;
  const money = cards.filter((c) => c.type === CardType.Money);
  const other = cards.filter((c) => c.type !== CardType.Money);
  return (
    <>
      {money.length > 0 && <span className="load-notes" style={{ maxWidth: room }}>{money.map((c) => <NoteCard key={c.id} note={{ card: c, count: 1, width: 38 }} />)}</span>}
      {other.length > 0 && <Load cards={other} room={room} big={999} />}
      {all.length > cards.length && <span className="parcel-more" dir="ltr">+{all.length - cards.length}</span>}
    </>
  );
}

/** The road, while something is being delivered. It covers no controls, takes
 *  no taps and leaves by itself. With reduced motion the same picture is
 *  simply shown and removed. */
export function DeliveryScene({ delivery: d, state, playerId, big = 62, low, style }: {
  delivery: Delivery;
  state: ClientGameState;
  playerId: string;
  /** Width of a card on the road, in px. */
  big?: number;
  /** A short screen: a swap goes as tickets, so both lanes stay low. */
  low?: boolean;
  style?: CSSProperties;
}) {
  const text = useCardText();
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(() => Math.min(window.innerWidth, 900));
  useLayoutEffect(() => {
    if (ref.current) setRoom(ref.current.clientWidth);
  }, []);
  const nameOf = (id?: string) => state.players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  const colorOf = (id?: string) => lookOf(state.players, id ?? "").color;
  const color = d.color ?? (d.reason === "rent"
    ? state.events.filter((e) => e.kind === "rentCharged" && e.actorId === d.toId && e.id < d.id).at(-1)?.color
    : undefined);
  const van = room < 480 ? 96 : 124;
  const inside = Math.min(room, 960) - 28;
  const many = d.parcels.length > 1;
  const one = d.parcels[0];
  const beside = inside - van - 10 - (one?.debt ? 74 : 0);
  const cause = d.reason && d.reason !== "rent" ? ACTION_CARD[d.reason] : CAUSE[d.kind];
  const chip = (id: string, size: number) => <span className="load-chip" data-tall={!many || undefined}><ChipArt size={size} color={colorOf(d.toId)} letter={[...nameOf(d.toId)][0]?.toLocaleUpperCase()} />{id && text.t.modes.chip}</span>;

  return (
    <div ref={ref} className="road" data-kind={d.kind} style={{ "--ms": `${d.ms}ms`, ...style } as CSSProperties} role="status">
      <p className="road-says">
        <span className="sign">{sentence(d, playerId, nameOf, text)}</span>
        {cause && <span className="road-why">{text.type(cause)}</span>}
        {color && <ColorTag color={color} />}
      </p>
      {d.kind === "justSayNo" ? (
        <div className="road-stop"><Load cards={one.cards} room={inside} big={big} /></div>
      ) : d.kind === "unfairTrade" ? (
        <>
          {[{ id: one.playerId, cards: one.cards }, { id: d.toId, cards: d.back ?? [] }].map((side, i) => (
            <div key={i} className={`road-lane${i ? " back" : ""}`}>
              <Van name={nameOf(side.id)} color={colorOf(side.id)} width={van} />
              <span className="parcel"><SmallLoad cards={side.cards} room={inside - van - 10} most={8} />{side.cards.length === 0 && <NoteCard note={{ card: { id: "none", type: CardType.Money, value: 0 }, count: 1, width: 38 }} />}</span>
            </div>
          ))}
        </>
      ) : d.kind === "forceDeal" ? (
        <>
          <div className="road-lane">
            <Van name={nameOf(one.playerId)} color={colorOf(one.playerId)} width={van} />
            <Load cards={one.cards} room={low ? 116 : big} big={low ? 999 : big} />
          </div>
          <div className="road-lane back">
            <Van name={nameOf(d.toId)} color={colorOf(d.toId)} width={van} />
            <Load cards={d.back ?? []} room={low ? 116 : big} big={low ? 999 : big} />
          </div>
        </>
      ) : many ? (
        <div className="road-lane many">
          {d.parcels.map((p) => (
            <span key={p.playerId} className="parcel">
              <span className="parcel-from" style={{ background: colorOf(p.playerId) }}>{p.playerId === playerId ? youSay(text.t.common.you) : nameOf(p.playerId)} {d.kind === "payment" && <b dir="ltr">{p.amount}M</b>}</span>
              <SmallLoad cards={p.cards} room={Math.max(104, Math.floor(inside / Math.min(d.parcels.length, Math.max(2, Math.floor(inside / 112)))) - 8)} />
              {p.debt && chip(p.playerId, 26)}
            </span>
          ))}
        </div>
      ) : (
        <div className="road-lane">
          <Van name={nameOf(d.fromId ?? one.playerId)} color={colorOf(d.fromId ?? one.playerId)} width={van} />
          {one.cards.length > 0 && (one.cards.length > 8 ? <span className="parcel"><SmallLoad cards={one.cards} room={beside} most={8} /></span> : <Load cards={one.cards} room={beside} big={big} />)}
          {!!one.hidden && <span className="load">{Array.from({ length: Math.min(4, one.hidden) }, (_, i) => <CardBack key={i} width={big * 0.8} />)}{one.hidden > 4 && <span className="parcel-more" dir="ltr">+{one.hidden - 4}</span>}</span>}
          {one.debt && chip(d.kind === "debtTaken" ? "" : one.playerId, d.kind === "debtTaken" ? big : 30)}
        </div>
      )}
    </div>
  );
}
