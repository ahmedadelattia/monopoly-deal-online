// Sizes of a house on the street, in px.
/** The roof and its sign are lower on short screens. */
export const roofOf = (low: boolean) => (low ? { roof: 9, sign: 31 } : { roof: 14, sign: 38 });
export const NEAR = 22;
/** What a house needs besides its cards. */
export const houseTrim = (low: boolean) => roofOf(low).roof + roofOf(low).sign + 16;
export const HOUSE_SIDES = 26;
/** A house this wide shows its cards at full size. */
const WHOLE = 460;

/** How many whole houses fit beside each other. */
export const housesAcross = (width: number, players: number) => Math.max(1, Math.min(players, Math.floor((width - 28) / WHOLE)));
