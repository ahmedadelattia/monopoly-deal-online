// Sizes of a house on the street, in px.
/** The roof and its sign are lower on short screens. */
export const roofOf = (low: boolean) => (low ? { roof: 9, sign: 31 } : { roof: 12, sign: 36 });
export const NEAR = 22;
/** What a house needs besides its cards. */
export const houseTrim = (low: boolean) => roofOf(low).roof + roofOf(low).sign + 10;
export const HOUSE_SIDES = 20;
/** A house this wide shows its cards at full size. */
const WHOLE = 460;

/** How many whole houses fit beside each other. */
export const housesAcross = (width: number, players: number) => Math.max(1, Math.min(players, Math.floor((width - 28) / WHOLE)));

/** How far the houses next door look in from the sides. */
export const peekOf = (moves: boolean) => (moves ? 13 : 5);

/** Width for the cards in one house, on a street this wide. */
export const houseRoom = (width: number, players: number) => {
  const across = housesAcross(width, players);
  return (width - peekOf(players > across) * 2) / across - 8 - HOUSE_SIDES;
};
