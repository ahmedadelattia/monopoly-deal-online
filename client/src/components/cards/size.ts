import { CardType, type Card } from "../../types/game";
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
export const stripHeight = (card: Card, width: number, name: string) => {
  const { u, coin, band } = measures(width, name);
  return card.type === CardType.Money ? coin + u * 0.5 : band + u * 0.75;
};

export const compactHeight = (name: string) => Math.round(2 * 10 * fitText(name, { width: 1, height: 1, max: 1 }).leading + 9);
