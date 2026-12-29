import type { CSSProperties, PointerEvent } from "react";
import {
  CardType, PROPERTY_COLOR_HEX, PropertyColor, SET_SIZE, bankTotal, calculateRent, isSetComplete,
  type Card, type PropertySet,
} from "../../types/game";
import { fmt } from "../../i18n/format";
import { useCardText } from "../../utils/card-text";
import { GameCard } from "../cards/GameCard";
import { stripHeight } from "../cards/size";
import { setCards } from "./rules";

const NONE = new Set<string>();

/** Real cards in a stack. Every covered card still shows its value and whole
 *  name. Missing cards wait as dashed places underneath, never over a name. */
export function Pile({ cards, width = 84, missing = 0, color, label, detail, fresh = NONE, selected, dropId, onOpen, onPick, onDragCard }: {
  cards: Card[];
  width?: number;
  missing?: number;
  color?: PropertyColor;
  label: string;
  detail?: string;
  fresh?: Set<string>;
  selected?: Set<string>;
  dropId?: string;
  /** Opens or chooses the whole stack. */
  onOpen?: () => void;
  /** Chooses one card of it. */
  onPick?: (card: Card) => void;
  onDragCard?: (e: PointerEvent<HTMLElement>, card: Card) => void;
}) {
  const text = useCardText();
  const full = Math.ceil(width * 1.46);
  const tops = cards.reduce<number[]>((sum, _, i) => [...sum, i === 0 ? 0 : sum[i - 1] + Math.ceil(stripHeight(cards[i - 1], width, text.name(cards[i - 1])))], []);
  const peek = Math.max(8, Math.round(width * 0.13));
  const last = cards.length ? tops[tops.length - 1] : -peek;
  const height = last + full + missing * peek;
  const body = (
    <>
      <span className="pile-cards" style={{ width, height }}>
        {Array.from({ length: missing }, (_, i) => (
          <i key={i} className="pile-slot" style={{ top: last + (missing - i) * peek, height: full, "--c": color ? PROPERTY_COLOR_HEX[color] : "transparent" } as CSSProperties} />
        ))}
        {cards.map((c, i) => (
          <GameCard
            key={c.id} card={c} width={width} form={i === cards.length - 1 ? "full" : "strip"} style={{ position: "absolute", top: tops[i], insetInlineStart: 0 }}
            className={fresh.has(c.id) ? "fresh" : undefined} selected={selected?.has(c.id)}
            onClick={onPick ? () => onPick(c) : undefined}
            onPointerDown={onDragCard && c.type === CardType.PropertyWildcard ? (e) => e.pointerType === "mouse" && onDragCard(e, c) : undefined}
          />
        ))}
      </span>
      <span className="pile-label"><strong>{label}</strong>{detail && <span>{detail}</span>}</span>
    </>
  );
  const props = { className: "pile", "data-touch-drop": dropId, style: { width: Math.max(width, 78) } };
  const spoken = [label, detail, cards.map(text.name).join(", ")].filter(Boolean).join(": ");
  return onOpen
    ? <button type="button" {...props} aria-label={spoken} onClick={onOpen}>{body}</button>
    : <div {...props} role="group" aria-label={spoken}>{body}</div>;
}

type Shared = Omit<Parameters<typeof Pile>[0], "cards" | "missing" | "color" | "label" | "detail">;

/** One colour group: how far it is, and what it charges. */
export function SetPile({ set, ...rest }: { set: PropertySet } & Shared) {
  const text = useCardText();
  const x = text.t.table;
  const loose = set.color === PropertyColor.Unassigned;
  const size = loose ? set.cards.length : SET_SIZE[set.color];
  const progress = isSetComplete(set) ? x.fullSet : fmt(x.nOfMax, { n: set.cards.length, max: size });
  return (
    <Pile
      {...rest} cards={setCards(set)} missing={Math.max(0, size - set.cards.length)} color={set.color} label={text.color(set.color)}
      detail={loose ? undefined : `${progress}, ${text.type(CardType.RentDual).toLocaleLowerCase()}\u00a0${calculateRent(set)}M`}
    />
  );
}

export function BankPile({ bank, ...rest }: { bank: Card[] } & Shared) {
  const text = useCardText();
  return <Pile {...rest} cards={[...bank].sort((a, b) => a.value - b.value)} label={text.t.common.bank} detail={`${bankTotal({ bank })}M`} />;
}
