// Original card drawings: flat shapes on a small grid, one ink.
import { CardType, PROPERTY_COLOR_HEX, type PropertyColor } from "../../types/game";
import { ALL_COLORS, CARD_INK } from "./paint";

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
