import type { Card } from "../../types/game";
import { fitText } from "../../utils/fit-text";

/** Sizes that have a floor, so small cards stay readable. */
export function measures(w: number, name = "") {
  const u = w / 10;
  const coin = Math.max(18, u * 2.6);
  const top = coin - u * 0.55;
  const { leading } = fitText(name, { width: 1, height: 1, max: 1 });
  const nameHeight = Math.max(u * 2.9, 2 * 9.5 * leading);
  return { u, coin, top, nameHeight, band: top + nameHeight + u * 0.35 };
}

/** How much of a covered card has to stay visible for its name to be read. */
export const stripHeight = (width: number, name: string) => {
  const { u, band } = measures(width, name);
  return band + u * 0.75;
};

/** A ticket narrower than this has its value on the corner. */
export const MINI = 100;

export const compactHeight = (name: string, width: number) =>
  Math.round(2 * 10 * fitText(name, { width: 1, height: 1, max: 1 }).leading + (width < MINI ? 8 : 11));

export const CARD_RATIO = 1.46;

/** Where each card of a stack starts, and how tall the stack is. */
export function stackLayout(cards: Card[], width: number, missing: number, nameOf: (c: Card) => string) {
  const full = Math.ceil(width * CARD_RATIO);
  const tops: number[] = [];
  let y = 0;
  cards.forEach((c, i) => {
    tops.push(y);
    if (i < cards.length - 1) y += Math.ceil(stripHeight(width, nameOf(c)));
  });
  const peek = Math.max(7, Math.round(width * 0.11));
  if (cards.length === 0) y = -peek;
  return { full, tops, last: y, peek, height: y + full + missing * peek };
}
