// Original card drawings: flat shapes on a small grid, one ink.
import type { ReactNode } from "react";
import { CardType, PROPERTY_COLOR_HEX, type PropertyColor } from "../../types/game";
import { ALL_COLORS, CARD_INK, type Pictured } from "./paint";

const line = { stroke: CARD_INK, strokeWidth: 2.5, strokeLinejoin: "round" } as const;

/** The two building cards show their building. The Co-Opoly theme renames
 *  them, so it gets a statue and a public hall. */
export function BuildingArt({ type, socialist }: { type: CardType; socialist: boolean }) {
  const hotel = type === CardType.Hotel;
  return (
    <svg viewBox="0 0 48 34" aria-hidden="true">
      {!hotel && !socialist && <path d="M4 17 24 3l20 14M9 14v18h30V14M20 32V22h8v10" fill="#1b8141" {...line} />}
      {hotel && !socialist && <path d="M5 32V3h24v29zM29 32V13h14v19zM11 9h4m4 0h4M11 16h4m4 0h4M34 19h4m-4 6h4M14 32v-8h6v8" fill="#db2b2b" {...line} />}
      {!hotel && socialist && <path d="M10 32h28v-6H10zM16 26V16h16v10zM24 3a5 5 0 1 0 .01 0zM17 16c0-4 3-5 7-5s7 1 7 5" fill="#db2b2b" {...line} />}
      {hotel && socialist && <path d="M3 32V13h42v19zM1 13 24 2l23 11zM10 32V17m9 15V17m10 15V17m9 15V17" fill="#db2b2b" {...line} />}
    </svg>
  );
}

const thin = { ...line, strokeWidth: 2, strokeLinecap: "round" } as const;
const open = { ...line, fill: "none", strokeLinecap: "round" } as const;
const RED = "#db2b2b";
const GREEN = "#1b8141";
const GOLD = "#f6b81f";
const BLUE = "#4f9fd0";
const PAPER = "#fff";

/** What each No Mercy card is about, as one small thing on the 48 by 34 grid. */
const THINGS: Record<Pictured, ReactNode> = {
  // A round chip with an arrow that takes it away.
  [CardType.ForcedDebt]: (
    <>
      <circle cx="18" cy="17" r="13" fill={RED} {...line} />
      <path d="M18 4v5M18 25v5M5 17h5M26 17h5" {...open} stroke={PAPER} />
      <circle cx="18" cy="17" r="6" fill={PAPER} {...thin} />
      <path d="M31 17h12m-5-5 5 5-5 5" {...open} />
    </>
  ),
  // Once round and off again.
  [CardType.GoAgain]: <path d="M36 9A15 13 0 1 0 39 19h-7a8 7 0 1 1-2-6l-4 3h15V4z" fill={GREEN} {...line} />,
  // A tied sack with a coin beside it.
  [CardType.Heist]: (
    <>
      <path d="M18 9h12l-3-6h-6zM18 9C9 15 7 31 13 31h22c6 0 4-16-5-22z" fill="#8d6b45" {...line} />
      <path d="M17 9h14" {...open} />
      <circle cx="37" cy="25" r="7" fill={GOLD} {...line} />
    </>
  ),
  // Three houses, each lower than the last, under a falling line.
  [CardType.MarketCrash]: (
    <>
      <path d="M4 32V18l5-4 5 4v14zM18 32v-9l5-4 5 4v9zM32 32v-5l5-4 5 4v5z" fill={BLUE} {...thin} />
      <path d="m5 5 12 6 8-3 17 9m0-8v8h-8" {...open} stroke={RED} strokeWidth={3} />
    </>
  ),
  [CardType.PassGoGoGo]: <path d="m4 5 11 12L4 29h8l11-12L12 5zm13 0 11 12-11 12h8l11-12L25 5zm13 0 11 12-11 12h5l11-12L35 5z" fill={RED} {...thin} />,
  // A house on a crane hook.
  [CardType.Repossession]: (
    <>
      <path d="M24 1v5m0 0a3.5 3.5 0 1 1-3.5 3.5" {...open} />
      <path d="m8 22 16-9 16 9M12 20v12h24V20M21 32v-7h6v7" fill={GOLD} {...line} />
    </>
  ),
  // Crooked boards and a patched roof.
  [CardType.Shack]: (
    <>
      <path d="m10 14 3 18h23l2-20z" fill="#b98a58" {...line} />
      <path d="M4 15 40 5l4 7L7 21z" fill={RED} {...line} />
      <path d="m20 32-1-10 7-1 1 11M31 20l4-.6v5l-4 .6z" fill={PAPER} {...thin} />
      <path d="m15 11 7-2 1 5-7 2z" fill={BLUE} {...thin} />
    </>
  ),
  // A fan of cards that share one colour.
  [CardType.SuperSlyDeal]: (
    <>
      <path d="m8 10 11-5 8 19-11 5z" fill={PAPER} {...thin} /><path d="m8 10 11-5 2 5-11 5z" fill={GREEN} {...thin} />
      <path d="M18 4h12v21H18z" fill={PAPER} {...thin} /><path d="M18 4h12v6H18z" fill={GREEN} {...thin} />
      <path d="m30 5 11 5-8 19-11-5z" fill={PAPER} {...thin} /><path d="m30 5 11 5-2 5-11-5z" fill={GREEN} {...thin} />
    </>
  ),
  // A stamped bill.
  [CardType.TaxCollector]: (
    <>
      <path d="M12 2h24v30l-4-3-4 3-4-3-4 3-4-3-4 3z" fill={PAPER} {...line} />
      <path d="M17 9h9M17 14h14M17 19h7" {...open} strokeWidth={2} />
      <circle cx="31" cy="22" r="5.5" fill="none" stroke={RED} strokeWidth="2.5" /><path d="m28 25 6-6" {...open} stroke={RED} />
    </>
  ),
  // A card torn in two.
  [CardType.ToughLuck]: (
    <>
      <path d="m9 6 13-3-3 8 5 5-5 7 3 7-10 2z" fill={PAPER} {...line} />
      <path d="m28 3 12 4-4 25-10-3-2-7 5-6-5-6z" fill="#b99be0" {...line} />
    </>
  ),
  // A tipped scale.
  [CardType.UnfairTrade]: (
    <>
      <path d="M24 4v25M15 31h18M7 7l34 5" {...open} />
      <path d="M2 17h12a6 5 0 0 1-12 0zm5-10-5 10m5-10 6 10" fill={GOLD} {...thin} />
      <path d="M34 23h12a6 5 0 0 1-12 0zm7-11-6 11m6-11 5 11" fill={RED} {...thin} />
    </>
  ),
  // A note on a fishing hook.
  [CardType.Yoink]: (
    <>
      <path d="M10 14h30v16H10z" fill="#cfe5b4" {...line} /><circle cx="25" cy="22" r="4.5" fill={PAPER} {...thin} />
      <path d="M36 1v14a5 5 0 0 1-10 0l3 2" {...open} stroke={RED} strokeWidth={3} />
    </>
  ),
};
export const ThingArt = ({ type }: { type: Pictured }) => <svg viewBox="0 0 48 34" aria-hidden="true">{THINGS[type]}</svg>;

/** A debt chip. In the holder's colour, with their initial, once it is owed. */
export function ChipArt({ color, letter, size }: { color?: string; letter?: string; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="chip">
      <circle cx="12" cy="12" r="10.5" fill={color ?? "#fff"} stroke={CARD_INK} strokeWidth="1.8" />
      <circle cx="12" cy="12" r="8.6" fill="none" stroke={color ? "#fff" : CARD_INK} strokeWidth="2.2" strokeDasharray="4.5 4.5" />
      {letter && <text x="12" y="16.2" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" stroke={color} strokeWidth="2.5" paintOrder="stroke">{letter}</text>}
    </svg>
  );
}

/** Equal arcs, one per colour the card can be used for. */
export function ColorRing({ colors }: { colors: PropertyColor[] }) {
  const list = colors.length > 0 ? colors : ALL_COLORS;
  const r = 27;
  const c = 2 * Math.PI * r;
  const part = c / list.length;
  return (
    <svg viewBox="0 0 70 70" aria-hidden="true">
      <g transform="rotate(-90 35 35)">
        {list.map((color, i) => (
          <circle
            key={color} cx="35" cy="35" r={r} fill="none" strokeWidth="13"
            stroke={PROPERTY_COLOR_HEX[color]} strokeDasharray={`${part} ${c - part}`} strokeDashoffset={-i * part}
          />
        ))}
      </g>
      <circle cx="35" cy="35" r="34" fill="none" stroke={CARD_INK} strokeWidth="1.6" />
      <circle cx="35" cy="35" r="20.5" fill="#fff" stroke={CARD_INK} strokeWidth="1.6" />
    </svg>
  );
}

/** Card back: the street at night. */
export function BackArt() {
  return (
    <svg viewBox="0 0 80 126" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <path d="M0 0h80v126H0z" fill="#1d2b4f" />
      <circle cx="57" cy="25" r="9" fill="#f6b81f" />
      <path d="M0 126V74l17-14 17 14v52z" fill="#e4432d" />
      <path d="M34 126V52h6V42h8v10h14v74z" fill="#8fd0e6" />
      <path d="M62 126V74l9-9v9l9-9v61z" fill="#2f8f5b" />
      <path d="M8 84h7v9H8zm12 0h7v9h-7zM40 60h6v8h-6zm10 0h6v8h-6zM40 76h6v8h-6zm10 0h6v8h-6zM67 82h8v9h-8zM13 104h9v22h-9zM44 102h8v24h-8zM67 104h8v22h-8z" fill="#fff" />
    </svg>
  );
}
