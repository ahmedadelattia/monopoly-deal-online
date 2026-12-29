// What No Mercy adds to the questions the table asks. The server decides; this
// only finds out beforehand what it will accept.
import {
  CardType, PropertyColor, isRainbowWildcard, isSetComplete,
  type Card, type ClientGameState, type ClientPlayer, type PropertySet,
} from "../../types/game";

export const tableCards = (p: ClientPlayer): Card[] => p.properties.flatMap((s) => s.cards);
export const chipsLeft = (p: ClientPlayer) => (p.debtChips ?? []).filter((holder) => !holder).length;
/** Everyone who holds one of this player's chips, once per chip. */
export const holdersOf = (p: ClientPlayer) => (p.debtChips ?? []).filter((id): id is string => !!id);

const real = (s: PropertySet) => s.cards.some((c) => !isRainbowWildcard(c));

/** Groups a Shack can go on: one per colour, and something has to be there. */
export function shackSets(me: ClientPlayer): PropertySet[] {
  const taken = new Set(me.properties.filter((s) => s.shack).map((s) => s.color));
  const seen = new Set<PropertyColor>();
  return me.properties.filter((s) => {
    if (s.color === PropertyColor.Unassigned || taken.has(s.color) || seen.has(s.color) || !real(s)) return false;
    seen.add(s.color);
    return true;
  });
}

/** Everyone a card can be played against, or just oneself when it is not
 *  aimed at anybody and does something. */
export function targetsIn(card: Card, state: ClientGameState, me: ClientPlayer): ClientPlayer[] {
  const others = state.players.filter((p) => p.id !== me.id && p.connected !== false);
  switch (card.type) {
    case CardType.DealBreaker: return others.filter((p) => p.properties.some(isSetComplete));
    case CardType.ForcedDebt: return others.filter((p) => chipsLeft(p) > 0);
    case CardType.Repossession: return others.filter((p) => tableCards(p).length > 1);
    case CardType.TaxCollector: return others.filter((p) => p.bank.length > 1);
    case CardType.ToughLuck: return others.filter((p) => p.handCount > 0);
    case CardType.UnfairTrade: return me.bank.length ? others : [];
    case CardType.Heist: return others.filter((p) => p.bank.length > 0);
    case CardType.MarketCrash:
    case CardType.SuperSlyDeal: return others.filter((p) => tableCards(p).length > 0);
    case CardType.Shack: return shackSets(me).length ? [me] : [];
    case CardType.PassGoGoGo: return (me.hand ?? []).filter((c) => c.id !== card.id).length < state.settings.maxHandSize ? [me] : [];
    case CardType.GoAgain: return [me];
    default: return others;
  }
}

/** Who has to be given a card before anything else this turn, once per chip. */
export function debtsDue(state: ClientGameState, me: ClientPlayer | undefined): string[] {
  const turn = state.turn;
  if (!me || !turn?.debtsDue || turn.playerId !== me.id || !me.hand?.length || turn.cardsPlayed >= state.settings.movesPerTurn) return [];
  return turn.debtsDue.map((chip) => me.debtChips?.[chip]).filter((id): id is string => !!id);
}

/** Shacks that cannot stay when only `keepId` does, and which of the given
 *  cards each of them may go with. */
export function movingShacks(me: ClientPlayer, keepId: string) {
  return me.properties.flatMap(({ shack, color }) => {
    if (!shack) return [];
    const with_ = me.properties.filter((s) => s.color === color).flatMap((s) => s.cards).filter((c) => c.id !== keepId);
    return with_.length ? [{ shack, color, companions: with_ }] : [];
  });
}

/** Shacks that go along with the last property of their colour. */
export function shacksAlong(me: ClientPlayer, picked: string[]): Card[] {
  return me.properties.flatMap((s) => {
    if (!s.shack || picked.includes(s.shack.id)) return [];
    const rest = me.properties.filter((o) => o.color === s.color).flatMap((o) => o.cards).filter((c) => !isRainbowWildcard(c) && !picked.includes(c.id));
    return rest.length ? [] : [s.shack];
  });
}
