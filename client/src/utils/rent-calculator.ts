import type { ClientPlayer, PropertyColor, RentParts } from "../types/game";
import { RENT_VALUES, SET_SIZE, SHACK_RENT, isRainbowWildcard } from "../types/game";

/** What the rent on a colour is made of, for this player. */
export function rentParts(player: ClientPlayer, color: PropertyColor): RentParts {
  const sets = player.properties.filter((s) => s.color === color);
  const cards = sets.flatMap((s) => s.cards);
  // A ten-colour wildcard has no colour of its own to charge rent for.
  if (cards.every(isRainbowWildcard)) return { base: 0 };
  const rents = RENT_VALUES[color];
  const full = cards.length >= SET_SIZE[color];
  return {
    base: rents[Math.min(cards.length, rents.length) - 1],
    house: full && sets.some((s) => s.house) ? 3 : undefined,
    hotel: full && sets.some((s) => s.hotel) ? 4 : undefined,
    shack: sets.some((s) => s.shack) ? SHACK_RENT : undefined,
  };
}

export function calculateRent(player: ClientPlayer, color: PropertyColor): number {
  const { base, house = 0, hotel = 0, shack = 0 } = rentParts(player, color);
  return base + house + hotel + shack;
}
