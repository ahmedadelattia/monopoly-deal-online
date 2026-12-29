import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { CardType, type Card, type ClientGameState } from "../../types/game";
import type { Delivery } from "../../utils/deliveries";
import { useCardText, type CardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { GameCard } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { NoteCard } from "./Holdings";
import { Van } from "../town/Van";
import { lookOf } from "../town/looks";
import { ACTION_CARD, youSay } from "./rules";

function sentence(d: Delivery, me: string, nameOf: (id?: string) => string, text: CardText): string {
  const x = text.t.table;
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
function SmallLoad({ cards, room }: { cards: Card[]; room: number }) {
  const money = cards.filter((c) => c.type === CardType.Money);
  const other = cards.filter((c) => c.type !== CardType.Money);
  return (
    <>
      {money.length > 0 && <span className="load-notes" style={{ maxWidth: room }}>{money.map((c) => <NoteCard key={c.id} note={{ card: c, count: 1, width: 38 }} />)}</span>}
      {other.length > 0 && <Load cards={other} room={room} big={999} />}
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

  return (
    <div ref={ref} className="road" data-kind={d.kind} style={{ "--ms": `${d.ms}ms`, ...style } as CSSProperties} role="status">
      <p className="road-says">
        <span className="sign">{sentence(d, playerId, nameOf, text)}</span>
        {color ? <ColorTag color={color} /> : d.reason && d.reason !== "rent" && <span className="road-why">{text.type(ACTION_CARD[d.reason])}</span>}
      </p>
      {d.kind === "justSayNo" ? (
        <div className="road-stop"><Load cards={one.cards} room={inside} big={big} /></div>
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
              <span className="parcel-from" style={{ background: colorOf(p.playerId) }}>{p.playerId === playerId ? youSay(text.t.common.you) : nameOf(p.playerId)} <b dir="ltr">{p.amount}M</b></span>
              <SmallLoad cards={p.cards} room={Math.max(104, Math.floor(inside / Math.min(d.parcels.length, Math.max(2, Math.floor(inside / 112)))) - 8)} />
            </span>
          ))}
        </div>
      ) : (
        <div className="road-lane">
          <Van name={nameOf(one.playerId)} color={colorOf(one.playerId)} width={van} />
          {one.cards.length > 0 && <Load cards={one.cards} room={inside - van - 10} big={big} />}
        </div>
      )}
    </div>
  );
}
