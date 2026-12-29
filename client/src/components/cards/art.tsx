// Original card emblems, drawn on a 64x64 grid with one ink weight and flat
// fills. Each action has its own picture and its own ground colour.
import type { ReactNode } from "react";
import { CardType, PropertyColor, PROPERTY_COLOR_HEX } from "../../types/game";

const INK = "#17211d";
const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;

const EMBLEMS: Partial<Record<CardType, ReactNode>> = {
  // Two cards sliding off a deck.
  [CardType.PassGo]: (
    <>
      <rect x="9" y="24" width="22" height="31" rx="3" fill="#fff" {...line} />
      <rect x="22" y="15" width="22" height="31" rx="3" fill="#7fcf9a" {...line} transform="rotate(12 33 30)" />
      <path d="M47 41h12m-6-6v12" fill="none" {...line} strokeWidth={4} />
    </>
  ),
  // A hand lifting one deed.
  [CardType.SlyDeal]: (
    <>
      <rect x="25" y="8" width="22" height="29" rx="2" fill="#fff" {...line} />
      <path d="M25 16h22" {...line} strokeWidth={6} />
      <path d="M8 58V45c0-8 6-10 12-13l9-5c5-2 7 3 3 6l-7 6h23c5 0 5 7 0 7 4 1 3 7-1 7 2 2 1 5-2 5z" fill="#a98bd6" {...line} />
    </>
  ),
  // Two deeds trading places.
  [CardType.ForceDeal]: (
    <>
      <rect x="6" y="19" width="20" height="26" rx="2" fill="#fff" {...line} />
      <path d="M6 26h20" {...line} strokeWidth={5} />
      <rect x="38" y="19" width="20" height="26" rx="2" fill="#f08a24" {...line} />
      <path d="M20 11c8-6 16-6 24 0m0 0v-7m0 7h-7M44 53c-8 6-16 6-24 0m0 0v7m0-7h7" fill="none" {...line} />
    </>
  ),
  // A whole street cracked in two.
  [CardType.DealBreaker]: (
    <>
      <path d="M5 52V31l10-9 10 9 2-2v23zM37 52V25l6-6 8 8 8 5v20z" fill="#fff" {...line} />
      <path d="M11 52V41h7v11M44 52V40h8v12" fill="#e4635b" {...line} />
      <path d="M34 6l-7 15 8 7-8 13 7 7-4 11" fill="none" stroke="#cf2f2b" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
    </>
  ),
  // A final demand with a coin slot.
  [CardType.DebtCollector]: (
    <>
      <path d="M12 6h40v50l-7-5-6 5-7-5-7 5-6-5-7 5z" fill="#fff" {...line} />
      <path d="M20 17h24M20 25h14" {...line} />
      <circle cx="37" cy="37" r="9" fill="#f7d038" {...line} />
      <path d="M37 33v8" {...line} />
    </>
  ),
  // A cake with one slice missing per guest.
  [CardType.Birthday]: (
    <>
      <path d="M8 34h48v20H8z" fill="#fff" {...line} />
      <path d="M8 34c0-7 5-9 24-9s24 2 24 9c-4 7-9 7-12 1-3 7-9 7-12 1-3 6-9 6-12-1-3 6-8 6-12-1z" fill="#e6629b" {...line} />
      <path d="M20 25V14m12 11V12m12 13V14" {...line} strokeWidth={4} />
      <path d="M20 7v1m12-3v1m12 1v1" stroke="#f08a24" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  // A raised palm on a road sign.
  [CardType.JustSayNo]: (
    <>
      <path d="M21 4h22l17 17v22L43 60H21L4 43V21z" fill="#cf2f2b" {...line} />
      <path d="M22 35V21c0-4 5-4 5 0v-4c0-4 5-4 5 0v3c0-4 5-4 5 0v5c0-4 5-4 5 0v13c0 9-4 14-11 14-6 0-9-4-11-8l-5-9c-1-4 3-5 5-2z" fill="#fff" {...line} strokeWidth={2.5} />
    </>
  ),
  // One coin stack becomes two.
  [CardType.DoubleTheRent]: (
    <>
      {[50, 42, 34].map((y) => <ellipse key={y} cx="20" cy={y} rx="13" ry="6" fill="#fff" {...line} />)}
      {[50, 42, 34, 26, 18, 10].map((y) => <ellipse key={`b${y}`} cx="45" cy={y} rx="13" ry="6" fill="#f08a24" {...line} />)}
      <path d="M13 12l10 10m0-10L13 22" {...line} strokeWidth={4} />
    </>
  ),
  [CardType.House]: (
    <>
      <path d="M12 30v25h40V30" fill="#fff" {...line} />
      <path d="M6 32L32 9l26 23" fill="none" {...line} strokeWidth={6} />
      <path d="M45 19V9h6v15" fill="#1b7f45" {...line} />
      <path d="M27 55V40h10v15" fill="#1b7f45" {...line} />
    </>
  ),
  [CardType.Hotel]: (
    <>
      <path d="M11 57V16h29v41z" fill="#fff" {...line} />
      <path d="M40 57V30h14v27z" fill="#cf2f2b" {...line} />
      <path d="M7 16h37M15 8h21v8H15z" fill="#cf2f2b" {...line} />
      <path d="M18 24h4m7 0h4M18 33h4m7 0h4M18 42h4m7 0h4M46 38h3m-3 9h3" {...line} />
      <path d="M22 57v-6h7v6" fill={INK} {...line} />
    </>
  ),
};

/** The Co-Opoly theme renames House and Hotel, so it gets its own pair. */
const SOCIALIST: Partial<Record<CardType, ReactNode>> = {
  // A plain civic statue plinth.
  [CardType.House]: (
    <>
      <path d="M10 57h44v-8H10zM17 49V34h30v15z" fill="#fff" {...line} />
      <circle cx="32" cy="14" r="8" fill="#cf2f2b" {...line} />
      <path d="M20 34c0-8 5-11 12-11s12 3 12 11z" fill="#cf2f2b" {...line} />
      <path d="M24 42h16" {...line} />
    </>
  ),
  // A stepped hall.
  [CardType.Hotel]: (
    <>
      <path d="M4 57V46h56v11zM11 46V35h42v11zM19 35V24h26v11z" fill="#cf2f2b" {...line} />
      <path d="M25 24v-9h14v9z" fill="#fff" {...line} />
      <path d="M27 57v-8h10v8" fill={INK} {...line} />
    </>
  ),
};

export function Emblem({ type, socialist = false }: { type: CardType; socialist?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {(socialist && SOCIALIST[type]) || EMBLEMS[type]}
    </svg>
  );
}

const ALL_COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);

/** Rent ring: equal arcs, one per colour the card can charge for. */
export function RentRing({ colors }: { colors: PropertyColor[] }) {
  const list = colors.length > 0 && colors.length <= 4 ? colors : ALL_COLORS;
  const r = 24;
  const c = 2 * Math.PI * r;
  const part = c / list.length;
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill={INK} />
      <g transform="rotate(-90 32 32)">
        {list.map((color, i) => (
          <circle
            key={color} cx="32" cy="32" r={r} fill="none" strokeWidth="13"
            stroke={PROPERTY_COLOR_HEX[color]} strokeDasharray={`${part - 1.2} ${c - part + 1.2}`} strokeDashoffset={-i * part}
          />
        ))}
      </g>
      <circle cx="32" cy="32" r="17" fill="#fff" stroke={INK} strokeWidth="2" />
      {/* A deed with a coin coming off it. */}
      <path d="M24 23h12v18H24z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M27 28h6m-6 4h4" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="38" cy="37" r="6" fill="#f7d038" stroke={INK} strokeWidth="2.2" />
    </svg>
  );
}

/** Note pattern: a ring of overlapping loops, one per million. */
export function NotePattern({ value }: { value: number }) {
  const n = Math.min(12, 4 + value);
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: n }, (_, i) => (
        <ellipse key={i} cx="50" cy="50" rx="46" ry="17" fill="none" stroke={INK} strokeOpacity="0.28" strokeWidth="1" transform={`rotate(${(180 / n) * i} 50 50)`} />
      ))}
    </svg>
  );
}

/** Card back: a small street plan with one lot picked out. */
export function BackPattern() {
  return (
    <svg viewBox="0 0 100 146" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
      <g fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="2.5">
        <path d="M9 9h82v128H9zM9 47h52M61 9v78M9 87h82M36 47v90M61 111h30M36 24h25" />
      </g>
      <path d="M61 47h30v40H61z" fill="var(--act, #d4f04a)" />
    </svg>
  );
}
