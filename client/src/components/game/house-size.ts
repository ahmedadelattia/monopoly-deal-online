// Sizes of the houses on the street, in px.
/** The roof and its sign are lower on short screens. Without a row of names
 *  above it, the sign also carries what that row would say. */
export const roofOf = (low: boolean, rich = false) => (rich ? { roof: 14, sign: 52 } : low ? { roof: 9, sign: 31 } : { roof: 12, sign: 36 });
export const NEAR = 22;
/** What a house needs besides its cards. */
export const houseTrim = (low: boolean, rich = false) => roofOf(low, rich).roof + roofOf(low, rich).sign + 10;
export const HOUSE_SIDES = 20;
/** Room between two houses. */
const BETWEEN = 8;
/** A house is never narrower than on a phone, nor stretched past this. */
const NARROW = 340;
const BROAD = 900;

/** How many whole houses fit beside each other. */
export const housesAcross = (width: number, players: number) => Math.max(1, Math.min(players, Math.floor((width - 10) / NARROW)));

/** A single house lets the ones next door look in from the sides. Several are
 *  always shown whole, with nothing cut off at the edge. */
export const peekOf = (moves: boolean, across: number) => (moves && across === 1 ? 13 : 5);

/** Width for the cards in one house, on a street this wide. */
export const houseRoom = (width: number, players: number, across: number) =>
  Math.min(BROAD, (width - peekOf(players > across, across) * 2) / across) - BETWEEN - HOUSE_SIDES;
export const cardRoom = (house: number) => house - BETWEEN - HOUSE_SIDES;

/** Shares a street out when everyone fits on it. Whoever needs more width to
 *  show whole cards gets it from neighbours with little, and the rest is
 *  shared as evenly as that allows. `fits` tells whether someone's whole cards
 *  fit in a house this wide. */
export function shareStreet(total: number, count: number, fits: (seat: number, width: number) => boolean): number[] {
  if (count === 1) return [Math.min(BROAD, total)];
  const least = Math.min(NARROW, total / count);
  const most = Math.min(BROAD, total - least * (count - 1));
  let spare = total - least * count;
  const need = Array.from({ length: count }, (_, i) => {
    if (fits(i, least) || !fits(i, most)) return least;
    let [no, yes] = [least, most];
    while (yes - no > 6) {
      const mid = (no + yes) / 2;
      if (fits(i, mid)) yes = mid; else no = mid;
    }
    return yes;
  });
  const widths = need.map(() => least);
  // The smallest wishes first, so that as many houses as possible stay whole.
  for (const i of need.map((_, k) => k).sort((a, b) => need[a] - need[b])) {
    if (need[i] - least <= spare) { spare -= need[i] - least; widths[i] = need[i]; }
  }
  const levelled = (level: number) => widths.map((w) => Math.max(w, Math.min(BROAD, level)));
  let [low, high] = [least, BROAD];
  for (let k = 0; k < 20; k++) {
    const mid = (low + high) / 2;
    if (levelled(mid).reduce((a, b) => a + b, 0) <= total) low = mid; else high = mid;
  }
  return levelled(low);
}
