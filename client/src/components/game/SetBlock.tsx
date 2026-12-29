import type { CSSProperties, PointerEvent, Ref } from "react";
import { House, Hotel } from "lucide-react";
import {
  CardType,
  PROPERTY_COLOR_FG,
  PROPERTY_COLOR_HEX,
  PropertyColor,
  SET_SIZE,
  bankTotal,
  calculateRent,
  isSetComplete,
  type Card,
  type PropertySet,
} from "../../types/game";
import { useWidth } from "../../hooks/useWidth";
import { fmt } from "../../i18n/format";
import { GameCard } from "../cards/GameCard";
import { MONEY_GROUND } from "../cards/paint";
import { useCardText } from "../../utils/card-text";
import { setCards } from "./rules";

const NONE = new Set<string>();

/** One colour group as a column of card tops. Missing cards are dashed
 *  places, so how close a set is reads without counting. */
export function SetBlock({ set, fresh = NONE, onOpen, dropId, onDragWild }: {
  set: PropertySet;
  fresh?: Set<string>;
  onOpen?: () => void;
  dropId?: string;
  onDragWild?: (e: PointerEvent<HTMLElement>, card: Card) => void;
}) {
  const text = useCardText();
  const x = text.t.table;
  const [ref, width] = useWidth<HTMLElement>(100);
  const loose = set.color === PropertyColor.Unassigned;
  const size = loose ? set.cards.length : SET_SIZE[set.color];
  const full = !loose && isSetComplete(set);
  const rent = `${text.type(CardType.RentDual)} ${calculateRent(set)}M`;
  const progress = full ? x.fullSet : fmt(x.nOfMax, { n: set.cards.length, max: size });
  const label = `${text.color(set.color)}, ${progress}${loose ? "" : `, ${rent}`}: ${setCards(set).map(text.name).join(", ")}`;
  const body = (
    <>
      <span className="block-head"><strong>{text.color(set.color)}</strong> {!loose && <span>{progress}</span>}</span>
      {setCards(set).map((card) => (
        <GameCard
          key={card.id} card={card} form="compact" width={width} className={fresh.has(card.id) ? "fresh" : undefined}
          onPointerDown={card.type === CardType.PropertyWildcard && onDragWild ? (e) => e.pointerType === "mouse" && onDragWild(e, card) : undefined}
        />
      ))}
      {Array.from({ length: Math.max(0, size - set.cards.length) }, (_, i) => (
        <i key={i} className="block-gap" style={{ "--c": PROPERTY_COLOR_HEX[set.color] } as CSSProperties} />
      ))}
      {!loose && <span className="block-foot">{rent}</span>}
    </>
  );
  const props = { className: "block", "data-full": full || undefined, "data-touch-drop": dropId };
  return onOpen ? (
    <button type="button" ref={ref as Ref<HTMLButtonElement>} {...props} aria-label={label} onClick={onOpen}>{body}</button>
  ) : (
    <div ref={ref as Ref<HTMLDivElement>} {...props} role="group" aria-label={label}>{body}</div>
  );
}

export function BankBlock({ bank, fresh = NONE, dropId, onOpen }: { bank: Card[]; fresh?: Set<string>; dropId?: string; onOpen?: () => void }) {
  const text = useCardText();
  const total = bankTotal({ bank });
  const sorted = [...bank].sort((a, b) => b.value - a.value);
  const body = (
    <>
      <span className="block-head"><strong>{text.t.common.bank}</strong> <span dir="ltr">{total}M</span></span>
      <span className="notes">
        {sorted.map((c) => (
          <span key={c.id} className={`note${fresh.has(c.id) ? " fresh" : ""}`} style={{ background: MONEY_GROUND[c.value] }}>{c.value}M</span>
        ))}
      </span>
    </>
  );
  const props = { className: "block", "data-touch-drop": dropId, "aria-label": `${text.t.common.bank}: ${total}M` };
  return onOpen && bank.length > 0
    ? <button type="button" {...props} onClick={onOpen}>{body}</button>
    : <div {...props} role="group">{body}</div>;
}

/** A set in one short block: colour, lots filled, and what it charges. */
export function SetChip({ set, fresh = NONE, onOpen, dropId }: { set: PropertySet; fresh?: Set<string>; onOpen?: () => void; dropId?: string }) {
  const text = useCardText();
  const loose = set.color === PropertyColor.Unassigned;
  const size = loose ? set.cards.length : SET_SIZE[set.color];
  const props = {
    className: "chip-set", "data-touch-drop": dropId,
    "data-fresh": set.cards.some((c) => fresh.has(c.id)) || undefined,
    style: { background: PROPERTY_COLOR_HEX[set.color], color: PROPERTY_COLOR_FG[set.color] },
  };
  const body = (
    <>
      <span style={{ gridColumn: "1 / -1" }}>{text.color(set.color)}</span>
      <span className="lots" role="img" aria-label={`${set.cards.length}/${size}`}>
        {Array.from({ length: size }, (_, i) => <i key={i} className={i < set.cards.length ? "on" : ""} />)}
        {set.house && <House size={13} aria-label={text.type(CardType.House)} />}
        {set.hotel && <Hotel size={13} aria-label={text.type(CardType.Hotel)} />}
      </span>
      {!loose && <span dir="ltr">{calculateRent(set)}M</span>}
    </>
  );
  return onOpen ? <button type="button" {...props} onClick={onOpen}>{body}</button> : <span {...props}>{body}</span>;
}

/** The bank in the same short form. */
export function BankChip({ bank, onOpen, dropId }: { bank: Card[]; onOpen?: () => void; dropId?: string }) {
  const text = useCardText();
  const props = { className: "chip-set", "data-touch-drop": dropId, style: { background: "#fff", color: "var(--ink)" } };
  const body = (
    <>
      <span style={{ gridColumn: "1 / -1", textTransform: "capitalize" }}>{text.vars.bank}</span>
      <span dir="ltr" style={{ gridColumn: "1 / -1" }}>{bankTotal({ bank })}M</span>
    </>
  );
  return onOpen && bank.length > 0
    ? <button type="button" {...props} onClick={onOpen}>{body}</button>
    : <span {...props}>{body}</span>;
}
