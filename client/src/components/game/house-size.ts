// Sizes of a house on the street, in px.
export const ROOF = 14;
export const SIGN = 38;
export const NEAR = 22;
/** What a house needs besides its cards. */
export const HOUSE_TRIM = ROOF + SIGN + 16;
export const HOUSE_SIDES = 26;
/** A house this wide shows its cards at full size. */
const WHOLE = 460;


/** How many whole houses fit beside each other. */
export const housesAcross = (width: number, players: number) => Math.max(1, Math.min(players, Math.floor((width - 28) / WHOLE)));
