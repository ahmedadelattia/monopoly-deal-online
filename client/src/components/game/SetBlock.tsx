import type { PointerEvent } from "react";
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
import { cardTint, fitName } from "../cards/paint";
import { useCardText } from "../../utils/card-text";

const NONE = new Set<string>();

/** One colour group drawn as a block of lots. Missing cards are empty lots,
 *  so how close a set is reads without counting. */
export function SetBlock({ set, fresh = NONE, onOpen, dropId, onDragWild, nameRoom = 64 }: {
  set: PropertySet;
  fresh?: Set<string>;
  onOpen?: () => void;
  dropId?: string;
  onDragWild?: (e: PointerEvent<HTMLElement>, card: Card) => void;
  /** Narrowest width a card name gets inside this block, in px. */
  nameRoom?: number;
}) {
  const text = useCardText();
  const loose = set.color === PropertyColor.Unassigned;
  const size = loose ? set.cards.length : SET_SIZE[set.color];
  const full = !loose && isSetComplete(set);
  const rent = calculateRent(set);
  const label = `${text.color(set.color)}, ${set.cards.length}/${size}${loose ? "" : `, ${text.type(CardType.RentDual)} ${rent}M`}: ${set.cards.map(text.name).join(", ")}`;
  const body = (
    <>
      <span className="block-head" style={{ background: PROPERTY_COLOR_HEX[set.color], color: PROPERTY_COLOR_FG[set.color], borderBottom: "1.5px solid var(--ink)" }}>
        <span>{text.color(set.color)}</span>
        <span dir="ltr">{set.cards.length}/{size}</span>
      </span>
      {set.cards.map((card) => {
        const wild = card.type === CardType.PropertyWildcard;
        return (
          <span
            key={card.id}
            className={`block-lot${fresh.has(card.id) ? " fresh" : ""}`}
            onPointerDown={wild && onDragWild ? (e) => e.pointerType === "mouse" && onDragWild(e, card) : undefined}
          >
            <b dir="ltr">{card.value}M</b>
            <span style={{ minWidth: 0, fontSize: fitName(text.name(card), nameRoom, 13.5, 3, 11) }}>{text.name(card)}</span>
          </span>
        );
      })}
      {Array.from({ length: Math.max(0, size - set.cards.length) }, (_, i) => (
        <span key={`empty${i}`} className="block-lot empty" />
      ))}
      {!loose && (
        <span className="block-foot" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
          <span>{text.type(CardType.RentDual)} <span dir="ltr">{rent}M</span></span>
          <span style={{ display: "flex", gap: 3 }}>
            {set.house && <House size={16} aria-label={text.type(CardType.House)} />}
            {set.hotel && <Hotel size={16} aria-label={text.type(CardType.Hotel)} />}
          </span>
        </span>
      )}
    </>
  );
  const props = { className: "block", "data-full": full || undefined, "data-touch-drop": dropId };
  return onOpen ? (
    <button type="button" {...props} aria-label={label} onClick={onOpen}>{body}</button>
  ) : (
    <div {...props} role="img" aria-label={label}>{body}</div>
  );
}

export function BankBlock({ bank, fresh = NONE, dropId, onOpen }: { bank: Card[]; fresh?: Set<string>; dropId?: string; onOpen?: () => void }) {
  const text = useCardText();
  const title = text.soc ? text.t.socialist.bank : text.t.common.bank;
  const total = bankTotal({ bank });
  const sorted = [...bank].sort((a, b) => b.value - a.value);
  const body = (
    <>
      <span className="block-head" style={{ background: "var(--ink)", color: "#fff" }}>
        <span style={{ textTransform: "capitalize" }}>{title}</span>
        <span dir="ltr">{total}M</span>
      </span>
      <span className="notes" style={{ minHeight: 32 }}>
        {sorted.map((c) => (
          <span key={c.id} className={`note${fresh.has(c.id) ? " fresh" : ""}`} style={{ ...cardTint({ ...c, colors: undefined }), paddingInlineStart: undefined }}>{c.value}M</span>
        ))}
      </span>
    </>
  );
  const props = { className: "block", "data-touch-drop": dropId, "aria-label": `${title}: ${total}M` };
  return onOpen && bank.length > 0
    ? <button type="button" {...props} onClick={onOpen}>{body}</button>
    : <div {...props} role="img">{body}</div>;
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
