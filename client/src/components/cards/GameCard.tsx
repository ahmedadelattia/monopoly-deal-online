import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import {
  CardType,
  PropertyColor,
  PROPERTY_COLOR_FG,
  PROPERTY_COLOR_HEX,
  RENT_VALUES,
  type Card,
} from "../../types/game";
import { fitText, useFontVersion } from "../../utils/fit-text";
import { isDoubleRent, isDual, isRainbow, isRent, useCardText, type CardText } from "../../utils/card-text";
import { BackArt, BuildingArt, ColorRing, ThingArt } from "./art";
import { FitText } from "./FitText";
import { MINI, NAME_MIN, compactHeight, measures, snugRoom } from "./size";
import { ACTION_GROUND, ALL_COLORS, MONEY_GROUND, isPictured } from "./paint";

export interface GameCardProps {
  card: Card;
  width?: number;
  /** `strip` prints the name at the top, for cards that another card covers.
   *  `compact` is a low ticket with the value and the whole name. */
  form?: "full" | "strip" | "compact";
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
  style?: CSSProperties;
  className?: string;
  /** Added to the spoken name, for example the set the card sits in. */
  hint?: string;
  /** On the table a small card hangs its value over the corner. */
  snug?: boolean;
}

export function GameCard({ card, width = 96, form = "full", selected, disabled, onClick, onPointerDown, onKeyDown, style, className, hint, snug }: GameCardProps) {
  const text = useCardText();
  const label = [text.name(card), card.type === CardType.Money ? "" : `${card.value}M`, text.face(card), hint].filter(Boolean).join(", ");
  const compact = form === "compact";
  const props = {
    className: `card${compact ? ` card-compact${width < MINI ? " mini" : ""}` : ""}${snug ? " snug" : ""}${className ? ` ${className}` : ""}`,
    "data-on": selected || undefined,
    "data-card": card.id,
    style: { "--w": `${width}px`, ...(compact ? { height: compactHeight(text.name(card), width) } : {}), ...style } as CSSProperties,
  };
  const face = compact ? <CompactFace card={card} width={width} text={text} /> : <Face card={card} width={width} strip={form === "strip"} snug={snug} text={text} />;
  if (!onClick) return <div {...props} role="img" aria-label={label} onPointerDown={onPointerDown}>{face}</div>;
  return (
    <button type="button" {...props} aria-label={label} aria-pressed={!!selected} disabled={disabled} onClick={onClick} onPointerDown={onPointerDown} onKeyDown={onKeyDown}>
      {face}
    </button>
  );
}

const Coin = ({ value, bottom }: { value: number; bottom?: boolean }) => (
  <b className={`card-coin${bottom ? " bottom" : ""}${value > 9 ? " wide" : ""}`} aria-hidden="true">{value}M</b>
);

const paint = (color: PropertyColor): CSSProperties => ({ background: PROPERTY_COLOR_HEX[color], color: PROPERTY_COLOR_FG[color] });

const Rows = ({ color, room, u, plain, caption }: { color: PropertyColor; room: number; u: number; plain?: boolean; caption?: string }) => {
  const rents = RENT_VALUES[color];
  const small = Math.max(8, Math.min(u * 0.9, 12));
  const head = caption ? small * 1.35 : 0;
  const size = Math.min(u * 1.2, (room - head) / rents.length / 1.2);
  return (
    <span className={`card-rents${plain ? " plain" : ""}`} style={{ fontSize: size, "--c": PROPERTY_COLOR_HEX[color] } as CSSProperties}>
      {caption && <small style={{ fontSize: small }}>{caption}</small>}
      {rents.map((rent, i) => (
        <span key={i} dir="ltr"><i>{i + 1}</i><s /><span>{rent}M</span></span>
      ))}
    </span>
  );
};

const upper = (s: string) => s.toLocaleUpperCase();

function Face({ card, width, strip, snug, text }: { card: Card; width: number; strip: boolean; snug?: boolean; text: CardText }) {
  useFontVersion();
  const name = text.name(card);
  const m = measures(width, name, snug);
  const { u } = m;
  const inner = u * 8.7;
  const frame = (children: ReactNode, background = "#fff", bottom = false) => (
    <>
      <span className="card-in" style={{ background }}>{children}</span>
      {!(isRainbow(card) && card.value === 0) && <Coin value={card.value} />}
      {bottom && !strip && width >= 60 && <Coin value={card.value} bottom />}
    </>
  );

  if (card.type === CardType.Money && strip) {
    return frame(<b className="card-worth" dir="ltr" style={{ height: m.band, fontSize: u * 2.7 }}>{card.value}M</b>, MONEY_GROUND[card.value]);
  }
  if (card.type === CardType.Money) {
    return frame(
      <span className="card-ring" style={{ marginTop: u * 2.1 }}><b dir="ltr" style={{ fontSize: u * (card.value > 9 ? 2.35 : 2.9) }}>{card.value}M</b></span>,
      MONEY_GROUND[card.value] ?? "#e9ece6", true,
    );
  }

  const label = (value: string, height: number) => <FitText width={snug ? snugRoom(width) : inner - u * 0.5} height={height} max={u * 1.34} min={snug ? NAME_MIN : 9.5} airy={snug}>{value}</FitText>;

  if (card.type === CardType.Property) {
    const color = card.colors?.[0] ?? PropertyColor.Brown;
    if (strip) return frame(<span className="card-band open" style={{ color: PROPERTY_COLOR_FG[color], height: m.band, paddingTop: m.top - u * 0.1 }}>{label(name, m.nameHeight)}</span>, PROPERTY_COLOR_HEX[color]);
    return frame(
      <>
        <span className="card-band" style={{ ...paint(color), height: m.band, paddingTop: m.top - u * 0.1 }}>{label(name, m.nameHeight)}</span>
        <Rows color={color} u={u} room={u * 13 - m.band} caption={width >= 66 ? text.type(CardType.RentDual) : undefined} />
      </>,
    );
  }

  const rainbow = isRainbow(card);
  if (card.type === CardType.PropertyWildcard && !rainbow) {
    const [a, b] = card.colors ?? [];
    const bare = width < 60;
    const one = Math.max(u * 1.55, m.nameHeight / 2, bare ? (u * 13 - m.top) / 2 - u * 0.4 : 0);
    const first = m.top + one + u * 0.15;
    // Covered, both names share the strip that stays in sight.
    return frame(
      <>
        <span className="card-band" style={{ ...paint(a), height: first, paddingTop: m.top - u * 0.1 }}>{label(text.color(a), one)}</span>
        <span className="card-band" style={{ ...paint(b), height: one + u * 0.4 }}>{label(text.color(b), one)}</span>
        {!bare && !strip && (
          <span className="card-pair">
            {[a, b].map((c) => <Rows key={c} color={c} u={u} plain room={u * 12.6 - first - one} />)}
          </span>
        )}
      </>, strip ? PROPERTY_COLOR_HEX[b] : undefined,
    );
  }

  const ground = ACTION_GROUND[card.type];
  if (strip) {
    return frame(
      <>
        {rainbow && <Rainbow height={m.top - u * 0.6} />}
        <span className="card-band open" style={{ height: rainbow ? m.nameHeight + u * 0.8 : m.band, paddingTop: rainbow ? 0 : m.top - u * 0.1 }}>{label(name, m.nameHeight)}</span>
      </>, ground,
    );
  }

  const building = card.type === CardType.House || card.type === CardType.Hotel;
  const thing = isPictured(card.type) ? card.type : null;
  const pictured = building || !!thing;
  const ringed = rainbow || isRent(card);
  const roomy = width >= 60;
  const colors = isDual(card) ? (card.colors ?? []) : [];
  const note = colors.length ? text.colors(card) : ringed ? text.t.cardFaces.anyColor : text.face(card);
  const short = ringed ? text.type(rentName(card)) : name;

  // The name sits inside the ring when it can be read there, otherwise on a
  // plate across it, so long names in other languages stay whole.
  const chord = { width: u * (ringed ? 3.7 : 6.1), height: u * (pictured ? 1.7 : ringed ? 2.2 : 4.3), max: u * 1.5, weight: 800, maxLines: pictured ? 1 : 3 };
  const inRing = fitText(upper(short), { ...chord, min: 7 });
  const across = { width: inner - u * 0.5, height: Math.max(u * 4, 24), max: u * 1.4, weight: 800 };
  const plate = (inRing.squeeze < 1 || inRing.size < 9) && fitText(short, across).size > inRing.size * inRing.squeeze;
  const top = rainbow ? u * 1.2 : u * 2.1;
  // On two lines the note stays clear of the second value; when that makes it
  // too small, the value gives way.
  const noteBox = (wide: number) => ({ width: u * wide, height: u * 3, max: Math.max(9.5, u * 1.02), min: 9, weight: 600 });
  const readable = (f: ReturnType<typeof fitText>) => f.squeeze > 0.85 && f.size >= 8;
  const free = fitText(note, noteBox(7.4));
  const beside = fitText(note, noteBox(5.9));
  const clear = width >= 84 && free.lines.length > 1 && readable(beside);
  const box = noteBox(clear ? 5.9 : 7.4);
  const noted = roomy && readable(clear ? beside : free);
  return frame(
    <>
      {rainbow && <Rainbow height={u * 1.9} />}
      <span className={`card-ring${ringed ? " open" : ""}`} data-plate={(pictured && plate) || undefined} style={{ marginTop: top }}>
        {ringed && <ColorRing colors={colors} />}
        {building && <BuildingArt type={card.type} socialist={text.soc} />}
        {thing && <ThingArt type={thing} />}
        {!plate && <FitText {...chord} min={7}>{upper(short)}</FitText>}
      </span>
      {plate && (
        <span className="card-plate" style={{ top: top + u * (pictured ? 5.3 : 3.5) + (rainbow ? u * 1.9 : 0) }}>
          <FitText {...across}>{short}</FitText>
        </span>
      )}
      {noted && (
        <span className={`card-note${clear ? " beside" : ""}`}><FitText {...box}>{note}</FitText></span>
      )}
    </>,
    ground, !rainbow && (!noted || (width >= 84 && (clear || free.lines.length === 1))),
  );
}

/** The word for rent of any kind. The colours are shown and not named. */
const rentName = (card: Card) => (isDoubleRent(card) ? CardType.DoubleRentDual : isRent(card) ? CardType.RentDual : card.type);

const Rainbow = ({ height }: { height: number }) => (
  <span className="card-rainbow" style={{ height }}>{ALL_COLORS.map((c) => <i key={c} style={{ background: PROPERTY_COLOR_HEX[c] }} />)}</span>
);

/** The top of a card on its own: value, colours and the whole name. */
function CompactFace({ card, width, text }: { card: Card; width: number; text: CardText }) {
  const height = compactHeight(text.name(card), width) - 6;
  // On a small ticket the value sits on the corner and the name has the rest.
  const mini = width < MINI;
  const room = width - (mini ? 19 : 33);
  const size = { max: mini ? 11.5 : 13, min: mini ? 8.5 : 9 };
  const line = (value: string, h: number, lines = 2) => <FitText align={mini ? "center" : "start"} width={room} height={h} {...size} maxLines={lines}>{value}</FitText>;
  const coin = <b className={`card-coin${card.value > 9 ? " wide" : ""}`} aria-hidden="true">{card.value}M</b>;
  if (card.type === CardType.PropertyWildcard && !isRainbow(card)) {
    const [a, b] = card.colors ?? [];
    return (
      <>
        <span className="compact-in two">{[a, b].map((c) => <span key={c} style={paint(c)}>{line(text.color(c), height / 2, 1)}</span>)}</span>
        {coin}
      </>
    );
  }
  const color = card.type === CardType.Property ? card.colors?.[0] : undefined;
  const dual = isDual(card) ? (card.colors ?? []) : [];
  const chips = isRainbow(card) || (isRent(card) && !isDual(card)) ? ALL_COLORS : dual;
  const word = isRent(card) ? text.type(rentName(card)) : text.name(card);
  const full = dual.length ? `${word}: ${text.colors(card)}` : word;
  // The colours are painted behind the coin, so on a tiny ticket "Rent" will do.
  const fit = fitText(full, { width: room, height, ...size, maxLines: 2 });
  const name = fit.size * fit.squeeze < 7.5 ? word : full;
  return (
    <>
      <span className="compact-in" data-chips={chips.length > 0 || undefined} style={color ? paint(color) : { background: card.type === CardType.Money ? MONEY_GROUND[card.value] : ACTION_GROUND[card.type] }}>
        {card.type === CardType.Money ? <b className="compact-money">{text.t.cardTypes.money}</b> : line(name, mini && chips.length ? height - 6 : height)}
        {chips.length > 0 && <span className="card-rainbow">{chips.map((c) => <i key={c} style={{ background: PROPERTY_COLOR_HEX[c] }} />)}</span>}
      </span>
      {!(isRainbow(card) && card.value === 0) && coin}
    </>
  );
}

export function CardBack({ width = 60, style }: { width?: number; style?: CSSProperties }) {
  return <div className="card card-back" aria-hidden="true" style={{ "--w": `${width}px`, ...style } as CSSProperties}><BackArt /></div>;
}

/** Cards named in a list or a notice. */
export function MiniCards({ cards, width = 104 }: { cards: Card[]; width?: number }) {
  return <span className="mini-cards">{cards.map((c) => <GameCard key={c.id} card={c} width={width} form="compact" />)}</span>;
}
