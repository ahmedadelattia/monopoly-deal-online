import type { Card } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { useFontVersion } from "../../utils/fit-text";
import { CARD_RATIO, stripHeight } from "../cards/size";

export const GAP = 6;
const MIN = 66;

export interface Rack { cols: number; rows: number; w: number; peek: number; last: number; height: number }

/** Lays the hand out in rows without any sideways overlap. The front row shows
 *  whole cards and the rows behind it the tops with the full name. When there
 *  is no room for that, every row shows only its tops. */
function rackLayout(cards: Card[], width: number, budget: number, max: number, nameOf: (c: Card) => string, onlyTops = false): Rack {
  const count = cards.length;
  if (count === 0) return { cols: 1, rows: 0, w: max, peek: 0, last: 0, height: 0 };
  const all: { whole: Rack; tops: Rack }[] = [];
  for (let cols = 1; cols <= Math.max(count, 4); cols++) {
    const w = Math.min(max, Math.floor((width - GAP * (cols - 1)) / cols));
    if (w < MIN) break;
    const rows = Math.ceil(count / cols);
    const peek = Math.ceil(Math.max(...cards.map((c) => stripHeight(w, nameOf(c)))));
    const full = Math.ceil(w * CARD_RATIO);
    const base = { cols, rows, w, peek };
    all.push({ whole: { ...base, last: full, height: (rows - 1) * peek + full }, tops: { ...base, last: peek, height: rows * (peek + 5) - 5 } });
  }
  const widest = (list: Rack[]) => list.filter((r) => r.height <= budget).sort((a, b) => b.w - a.w || a.height - b.height)[0];
  return (onlyTops ? undefined : widest(all.map((r) => r.whole))) ?? widest(all.map((r) => r.tops)) ?? all.map((r) => r.tops).sort((a, b) => a.height - b.height)[0];
}

export function useRack(cards: Card[], width: number, budget: number, max: number, onlyTops: boolean) {
  useFontVersion();
  const text = useCardText();
  return rackLayout(cards, width, onlyTops ? budget * 0.62 : budget, max, text.name, onlyTops);
}
