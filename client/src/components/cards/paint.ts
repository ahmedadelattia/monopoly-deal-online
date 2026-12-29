import type { CSSProperties } from "react";
import { CardType, PROPERTY_COLOR_FG, PROPERTY_COLOR_HEX, type Card } from "../../types/game";
import { isRainbow } from "../../utils/card-text";

export const ACTION_GROUND: Partial<Record<CardType, string>> = {
  [CardType.PassGo]: "#b9e3c6",
  [CardType.SlyDeal]: "#d9c8ef",
  [CardType.ForceDeal]: "#ffd2ad",
  [CardType.DealBreaker]: "#f4a9a4",
  [CardType.DebtCollector]: "#cfd6da",
  [CardType.Birthday]: "#ffc9de",
  [CardType.JustSayNo]: "#a9d6f0",
  [CardType.DoubleTheRent]: "#f6e08a",
  [CardType.House]: "#cde8a8",
  [CardType.Hotel]: "#f0bfa0",
};

export const MONEY_GROUND: Record<number, string> = {
  1: "#f4ecc9", 2: "#f5bfa6", 3: "#bfe0a4", 4: "#9fcbe8", 5: "#cbb3e2", 10: "#f5c542",
};

const NARROW = /[iljfI.,'’:! ]/;
const WIDE = /[mwMW@]/;

/** Estimated width of a word in Barlow Condensed Bold, in ems. */
function wordWidth(word: string): number {
  let em = 0;
  for (const ch of word) {
    if (/\p{M}/u.test(ch)) continue;
    const code = ch.codePointAt(0) ?? 0;
    em += code > 0x36f ? 0.68 : NARROW.test(ch) ? 0.3 : /[rt]/.test(ch) ? 0.38 : WIDE.test(ch) ? 0.72 : /\p{Lu}/u.test(ch) ? 0.52 : 0.48;
  }
  return em;
}

/** Largest size at which the name fits in `lines` lines, breaking only
 *  between words, so names are always whole. */
export function fitName(text: string, room: number, max: number, lines = 2, min = 10): number {
  const words = text.split(/\s+/).flatMap((w) => w.split(/(?<=-)/)).map(wordWidth);
  for (let size = max; size > min; size -= 0.5) {
    let used = 1;
    let x = 0;
    let fits = true;
    for (const w of words) {
      const px = w * size;
      if (px > room) { fits = false; break; }
      const next = x === 0 ? px : x + 0.24 * size + px;
      if (next > room) { used++; x = px; } else x = next;
    }
    if (fits && used <= lines) return size;
  }
  return min;
}

/** Colour used for a card in lists: its value chip and swatch. */
export function cardTint(card: Card): CSSProperties {
  if (card.type === CardType.Money) return { background: MONEY_GROUND[card.value], color: "var(--ink)" };
  if (isRainbow(card) || card.type === CardType.RentWild) return { background: "#fff", color: "var(--ink)" };
  const [a, b] = card.colors ?? [];
  if (a && b) {
    return { background: `linear-gradient(90deg, ${PROPERTY_COLOR_HEX[a]} 0 6px, ${PROPERTY_COLOR_HEX[b]} 6px 12px, #fff 12px)`, color: "var(--ink)", paddingInlineStart: 16 };
  }
  if (a) return { background: PROPERTY_COLOR_HEX[a], color: PROPERTY_COLOR_FG[a] };
  return { background: ACTION_GROUND[card.type], color: "var(--ink)" };
}
