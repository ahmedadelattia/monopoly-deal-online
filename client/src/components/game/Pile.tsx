import type { CSSProperties, PointerEvent, ReactNode } from "react";
import {
  CardType, PROPERTY_COLOR_HEX, PropertyColor, SET_SIZE, calculateRent, isSetComplete,
  type Card, type PropertySet,
} from "../../types/game";
import { comma, fmt } from "../../i18n/format";
import { useCardText, type CardText } from "../../utils/card-text";
import { fitText } from "../../utils/fit-text";
import { FitText } from "../cards/FitText";
import { GameCard } from "../cards/GameCard";
import { isSnug, stackLayout } from "../cards/size";
import { labelHeight, missingIn } from "./holdings";
import { setCards } from "./rules";

/** Picking something out of a stack: a card, or the whole set. */
export interface Picking {
  card?: (card: Card, set: PropertySet) => boolean;
  set?: (set: PropertySet) => boolean;
  /** Shown instead of the label when nothing in the set can be picked. */
  why?: (set: PropertySet) => string;
  /** Ids of picked cards, or `set:colour`. */
  chosen: Set<string>;
  onCard?: (card: Card) => void;
  onSet?: (set: PropertySet) => void;
}

export interface StackProps {
  set: PropertySet;
  /** Card width, and the width of the column it stands in. */
  width: number;
  column?: number;
  style?: "big" | "compact" | "folded";
  /** Say the colour in the label too. */
  named?: boolean;
  fresh?: Set<string>;
  dropId?: string;
  pick?: Picking;
  onOpen?: () => void;
  onDragCard?: (e: PointerEvent<HTMLElement>, card: Card) => void;
}

const NONE = new Set<string>();

function setSummary(set: PropertySet, text: CardText) {
  const x = text.t.table;
  const loose = set.color === PropertyColor.Unassigned;
  const full = !loose && isSetComplete(set);
  const progress = loose ? text.color(set.color) : full ? x.fullSet : fmt(x.nOfMax, { n: set.cards.length, max: SET_SIZE[set.color] });
  const rent = loose ? null : `${calculateRent(set)}M`;
  const name = text.type(CardType.RentDual);
  // German writes nouns with a capital.
  const word = document.documentElement.lang === "de" ? name : name.toLocaleLowerCase();
  const cap = progress.charAt(0).toLocaleUpperCase() + progress.slice(1);
  return {
    full,
    short: rent ? `${cap}${comma()}${rent}` : cap,
    long: rent ? `${cap}${comma()}${word}\u00a0${rent}` : cap,
    spoken: [text.color(set.color), loose ? null : progress, rent && `${word} ${rent}`].filter(Boolean).join(", "),
  };
}

/** One set as real cards. `big` shows a stack where every covered card keeps
 *  its value and name; `compact` shows card tops; `folded` lists the names of
 *  a finished set on one card. */
export function SetStack({ set, width, column = width, style = "big", named, fresh = NONE, dropId, pick, onOpen, onDragCard }: StackProps) {
  const text = useCardText();
  const cards = setCards(set);
  const sum = setSummary(set, text);
  const setOk = pick?.set?.(set) ?? false;
  const cardOk = (c: Card) => pick?.card?.(c, set) ?? false;
  const off = !!pick && !setOk && !cards.some(cardOk);
  const chosen = pick?.chosen.has(`set:${set.color}`);
  const extra = (c: Card, last: boolean) => ({
    className: [fresh.has(c.id) ? "fresh" : "", cardOk(c) ? "can" : "", last ? "last" : ""].join(" ").trim() || undefined,
    selected: pick?.chosen.has(c.id),
    hint: text.color(set.color),
    onClick: pick?.onCard && cardOk(c) ? () => pick.onCard?.(c) : undefined,
    onPointerDown: onDragCard && c.type === CardType.PropertyWildcard ? (e: PointerEvent<HTMLElement>) => { if (e.pointerType === "mouse") onDragCard(e, c); } : undefined,
  });

  let body: ReactNode;
  if (style === "big") {
    const missing = missingIn(set);
    const s = stackLayout(cards, width, missing, text.name);
    body = (
      <span className="stack-cards" style={{ width, height: s.height }}>
        {Array.from({ length: missing }, (_, i) => <i key={i} className="pile-slot" style={{ top: s.last + (missing - i) * s.peek, height: s.full }} />)}
        {cards.map((c, i) => (
          <GameCard key={c.id} card={c} width={width} snug={isSnug(width)} form={i === cards.length - 1 ? "full" : "strip"} style={{ position: "absolute", top: s.tops[i], left: 0, ...(i < cards.length - 1 ? { height: s.tops[i + 1] - s.tops[i] + width * 0.07 + 2 } : {}) }} {...extra(c, i === cards.length - 1)} />
        ))}
      </span>
    );
  } else if (style === "compact") {
    body = <span className="stack-tops" style={{ width }}>{cards.map((c, i) => <GameCard key={c.id} card={c} width={width} form="compact" {...extra(c, i === cards.length - 1)} />)}</span>;
  } else {
    body = (
      <span className="stack-folded" style={{ width, "--c": PROPERTY_COLOR_HEX[set.color] } as CSSProperties}>
        {cards.map((c) => <FitText key={c.id} width={width - 12} height={12} max={11} min={9.5} maxLines={1}>{text.name(c)}</FitText>)}
      </span>
    );
  }
  // The label has a fixed place, and a finished set wears it as a badge with
  // room on both sides. The word "rent" only stays where it can be read.
  const tall = named ? 36 : style === "big" ? labelHeight(width) : 17;
  const wide = (style === "big" ? column : width) - 14;
  const biggest = style === "big" ? (width > 160 ? 17 : 14.5) : 12;
  const long = fitText(sum.long, { width: wide, height: tall, max: biggest, min: 6, maxLines: 1, font: "--font-ui" }).size >= Math.min(12.5, biggest);
  const words = off ? (pick?.why?.(set) ?? sum.short) : named ? `${text.color(set.color)}: ${sum.long}` : style === "big" && long ? sum.long : sum.short;
  const props = {
    className: `stack-set ${style}${named ? " named" : ""}`, "data-full": sum.full || undefined, "data-off": off || undefined, "data-can": setOk || undefined, "data-on": chosen || undefined,
    "data-touch-drop": dropId, style: { width: column },
  };
  const all = (
    <>
      {body}
      <span className="stack-label" style={{ height: tall }}>
        <FitText font="--font-ui" width={wide} height={tall - 2} max={biggest} min={9.5} maxLines={named ? 2 : 1}>{words}</FitText>
      </span>
    </>
  );
  const spoken = `${sum.spoken}${off ? `, ${words}` : ""}: ${cards.map(text.name).join(", ")}`;
  const act = setOk && pick?.onSet ? () => pick.onSet?.(set) : pick ? undefined : onOpen;
  return act
    ? <button type="button" {...props} aria-pressed={setOk ? !!chosen : undefined} aria-label={spoken} onClick={act}>{all}</button>
    : <div {...props} role="group" aria-label={spoken}>{all}</div>;
}
