import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import {
  CardType,
  PropertyColor,
  PROPERTY_COLOR_FG,
  PROPERTY_COLOR_HEX,
  RENT_VALUES,
  type Card,
} from "../../types/game";
import { isRainbow, useCardText } from "../../utils/card-text";
import { BackPattern, Emblem, NotePattern, RentRing } from "./art";
import { ACTION_GROUND, MONEY_GROUND, cardTint, fitName } from "./paint";

export interface GameCardProps {
  card: Card;
  width?: number;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  style?: CSSProperties;
  /** Added to the spoken name, for example the set the card sits in. */
  hint?: string;
}

export function GameCard({ card, width = 96, selected, disabled, onClick, onPointerDown, onKeyDown, style, hint }: GameCardProps) {
  const text = useCardText();
  const label = [text.name(card), card.type === CardType.Money ? "" : `${card.value}M`, text.face(card), hint].filter(Boolean).join(", ");
  const props = {
    className: "card",
    "data-on": selected || undefined,
    "data-card": card.id,
    style: { "--w": `${width}px`, ...style } as CSSProperties,
  };
  const face = <Face card={card} width={width} />;
  if (!onClick) return <div {...props} role="img" aria-label={label}>{face}</div>;
  return (
    <button type="button" {...props} aria-label={label} aria-pressed={!!selected} disabled={disabled} onClick={onClick} onPointerDown={onPointerDown} onKeyDown={onKeyDown}>
      {face}
    </button>
  );
}

const Coin = ({ value, style }: { value: number; style?: CSSProperties }) => (
  <span className="card-coin" style={style}>{value}M</span>
);

function Name({ children, width, room = 0.92, max = 0.155, style }: { children: string; width: number; room?: number; max?: number; style?: CSSProperties }) {
  return (
    <div className="card-name" style={{ fontSize: fitName(children, width * room, width * max), ...style }}>
      {children}
    </div>
  );
}

function Ladder({ color, narrow }: { color: PropertyColor; narrow?: boolean }) {
  return (
    <div className={`card-ladder${narrow ? " narrow" : ""}`}>
      {RENT_VALUES[color].map((rent, i) => (
        <div key={i}>
          {narrow ? <span>{i + 1}</span> : (
            <span className="card-pips">{Array.from({ length: i + 1 }, (_, n) => <i key={n} style={{ background: PROPERTY_COLOR_HEX[color] }} />)}</span>
          )}
          <span dir="ltr">{rent}M</span>
        </div>
      ))}
    </div>
  );
}

const band = (color: PropertyColor): CSSProperties => ({
  background: PROPERTY_COLOR_HEX[color], color: PROPERTY_COLOR_FG[color],
});
const STRIPES = `linear-gradient(90deg, ${Object.values(PropertyColor)
  .filter((c) => c !== PropertyColor.Unassigned)
  .map((c, i) => `${PROPERTY_COLOR_HEX[c]} ${i * 10}% ${(i + 1) * 10}%`)
  .join(", ")})`;

function Face({ card, width }: { card: Card; width: number }) {
  const text = useCardText();
  const wrap = (children: ReactNode, background?: string) => (
    <span className="card-face" style={{ background }}>{children}</span>
  );

  if (card.type === CardType.Money) {
    return wrap(
      <>
        <NotePattern value={card.value} />
        <span className="card-top"><Coin value={card.value} /></span>
        <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontWeight: 700, fontSize: width * 0.44, direction: "ltr" }}>
          {card.value}M
        </span>
      </>,
      MONEY_GROUND[card.value] ?? "#e9ece6",
    );
  }

  if (card.type === CardType.PropertyWildcard) {
    if (isRainbow(card)) {
      return wrap(
        <>
          <span style={{ background: STRIPES, borderBottom: "2px solid var(--ink)" }}>
            <span className="card-top"><Coin value={card.value} /></span>
            <span style={{ display: "block", background: "#fff", borderTop: "2px solid var(--ink)", paddingTop: width * 0.04 }}>
              <Name width={width}>{text.name(card)}</Name>
            </span>
          </span>
          <span className="card-art"><RentRing colors={[]} /></span>
          <span className="card-note">{text.t.cardFaces.anyColor}</span>
        </>,
      );
    }
    const [a, b] = card.colors ?? [];
    return wrap(
      <>
        <span style={{ ...band(a), display: "flex", alignItems: "center", gap: 2, padding: width * 0.045, minHeight: width * 0.36 }}>
          <Coin value={card.value} />
          <Name width={width} room={0.6} style={{ flex: 1, padding: 0 }}>{text.color(a)}</Name>
        </span>
        <span style={{ ...band(b), borderBlock: "2px solid var(--ink)", padding: `${width * 0.045}px 0 0` }}>
          <Name width={width}>{text.color(b)}</Name>
        </span>
        <span style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "stretch" }}>
          {[a, b].map((c, i) => (
            <span key={c} style={{ display: "flex", flexDirection: "column", background: `color-mix(in srgb, ${PROPERTY_COLOR_HEX[c]} 22%, #fff)`, borderInlineStart: i ? "1px solid var(--ink)" : undefined }}>
              <Ladder color={c} narrow />
            </span>
          ))}
        </span>
      </>,
    );
  }

  if (card.type === CardType.Property) {
    const color = card.colors?.[0] ?? PropertyColor.Brown;
    return wrap(
      <>
        <span style={{ ...band(color), borderBottom: "2px solid var(--ink)" }}>
          <span className="card-top"><Coin value={card.value} /></span>
          <Name width={width}>{text.name(card)}</Name>
        </span>
        <Ladder color={color} />
      </>,
    );
  }

  if (card.type === CardType.RentDual || card.type === CardType.RentWild) {
    const dual = card.type === CardType.RentDual ? (card.colors ?? []) : [];
    return wrap(
      <>
        <span className="card-top">
          <Coin value={card.value} />
          <span style={{ display: "flex", gap: 2 }}>
            {dual.map((c) => <i key={c} style={{ width: width * 0.17, height: width * 0.2, background: PROPERTY_COLOR_HEX[c], border: "1px solid var(--ink)" }} />)}
          </span>
        </span>
        <Name width={width}>{text.type(card.type)}</Name>
        <span className="card-art"><RentRing colors={dual} /></span>
        <span className="card-note">{dual.length ? text.colors(card) : text.t.cardFaces.anyColor}</span>
      </>,
      "#fff",
    );
  }

  const roomy = width >= 86;
  return wrap(
    <>
      <span className="card-top"><Coin value={card.value} /></span>
      <Name width={width}>{text.name(card)}</Name>
      <span className="card-art"><Emblem type={card.type} socialist={text.soc} /></span>
      {roomy && <span className="card-note">{text.face(card)}</span>}
    </>,
    ACTION_GROUND[card.type],
  );
}

export function CardBack({ width = 60 }: { width?: number }) {
  return (
    <div className="card card-back" aria-hidden="true" style={{ "--w": `${width}px` } as CSSProperties}>
      <BackPattern />
    </div>
  );
}

/** A card named in a list or notice. */
export function MiniCard({ card, index = 0 }: { card: Card; index?: number }) {
  const text = useCardText();
  return (
    <span className="mini" style={{ animationDelay: `${index * 90}ms` }}>
      <i style={cardTint(card)}>{card.value}M</i>
      {card.type !== CardType.Money && <span>{text.name(card)}</span>}
    </span>
  );
}

export function MiniCards({ cards }: { cards: Card[] }) {
  return <span className="mini-cards">{cards.map((c, i) => <MiniCard key={c.id} card={c} index={i} />)}</span>;
}
