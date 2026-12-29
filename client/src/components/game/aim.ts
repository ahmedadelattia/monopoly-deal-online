// What a card still needs before it can be played, and what may be chosen for
// it. Kept apart from every view, so a sheet, a house or a pile can all ask.
import { CardType, PropertyColor, isNoMercy, type Card, type CardCategory, type ClientGameState, type ClientPlayer, type PropertySet } from "../../types/game";
import { calculateRent } from "../../utils/rent-calculator";
import { isDoubleRent, isDual, isRent } from "../../utils/card-text";
import { COLORS, buildableSets, fullSets, looseCards, setCards } from "./rules";
import { shackSets, tableCards, targetsIn } from "./no-mercy";

export type Need = "mine" | "theirs" | "player" | "theirSet" | "mySet" | "rentColor" | "cardColor"
  /** One card from each of several players, a colour to take from everyone, or a kind of card. */
  | "picks" | "anyColor" | "category";

export interface Aim {
  /** My card to hand over. */
  mine?: string;
  /** Their card to take. */
  theirs?: string;
  player?: string;
  color?: PropertyColor;
  picks?: Record<string, string>;
  category?: CardCategory;
}

const NEEDS: Partial<Record<CardType, Need[]>> = {
  [CardType.SlyDeal]: ["theirs"],
  [CardType.ForceDeal]: ["mine", "theirs"],
  [CardType.DealBreaker]: ["theirSet"],
  [CardType.DebtCollector]: ["player"],
  [CardType.RentDual]: ["rentColor"],
  [CardType.RentWild]: ["rentColor", "player"],
  [CardType.House]: ["mySet"],
  [CardType.Hotel]: ["mySet"],
  [CardType.PropertyWildcard]: ["cardColor"],
  [CardType.DoubleRentDual]: ["rentColor"],
  [CardType.DoubleRentWild]: ["rentColor"],
  [CardType.ForcedDebt]: ["player"],
  [CardType.Yoink]: ["player"],
  [CardType.Repossession]: ["player"],
  [CardType.TaxCollector]: ["player"],
  [CardType.UnfairTrade]: ["player"],
  [CardType.ToughLuck]: ["player", "category"],
  [CardType.Shack]: ["mySet"],
  [CardType.Heist]: ["picks"],
  [CardType.MarketCrash]: ["picks"],
  [CardType.SuperSlyDeal]: ["anyColor"],
};
/** In No Mercy every rent card charges everybody. */
export const needsOf = (card: Card, state: ClientGameState): Need[] =>
  card.type === CardType.RentWild && isNoMercy(state.settings) ? ["rentColor"] : (NEEDS[card.type] ?? []);

export interface Targets {
  players: ClientPlayer[];
  /** Cards that may be taken, by owner. */
  cards: { player: ClientPlayer; cards: Card[] }[];
  myCards: Card[];
  sets: { player: ClientPlayer; sets: PropertySet[] }[];
  mySets: PropertySet[];
  /** Cards to pick one of, by owner. */
  piles: { player: ClientPlayer; cards: Card[] }[];
  /** Colours rent can be asked for, dearest first. */
  rents: { color: PropertyColor; rent: number }[];
}

export function targetsFor(card: Card, state: ClientGameState, me: ClientPlayer): Targets {
  const house = !isNoMercy(state.settings);
  const everyone = state.players.filter((p) => p.id !== me.id && p.connected !== false);
  const players = house ? everyone : targetsIn(card, state, me).filter((p) => p !== me);
  const factor = isDoubleRent(card) ? 2 : 1;
  return {
    players,
    cards: players.map((player) => ({ player, cards: looseCards(player) })).filter((x) => x.cards.length > 0),
    myCards: looseCards(me),
    sets: players.map((player) => ({ player, sets: fullSets(player) })).filter((x) => x.sets.length > 0),
    mySets: card.type === CardType.Shack ? shackSets(me) : buildableSets(me, card.type, state.settings),
    piles: players.map((player) => ({ player, cards: card.type === CardType.Heist ? [...player.bank].sort((a, b) => b.value - a.value) : tableCards(player) })),
    rents: (isRent(card) && !isDual(card) ? COLORS : (card.colors ?? []))
      .map((color) => ({ color, rent: calculateRent(me, color) * factor }))
      .filter((o) => o.rent > 0)
      .sort((a, b) => b.rent - a.rent),
  };
}

/** The only possible answers, filled in so nobody has to tap them. */
export function presetAim(card: Card, t: Targets, state: ClientGameState): Aim {
  const needs = needsOf(card, state);
  return {
    player: needs.includes("player") && t.players.length === 1 ? t.players[0].id : undefined,
    color: needs.includes("rentColor") && t.rents.length === 1 ? t.rents[0].color
      : needs.includes("mySet") && t.mySets.length === 1 ? t.mySets[0].color : undefined,
  };
}

/** The message for the server, or null while something is still missing. */
export function aimPayload(card: Card, aim: Aim, t: Targets, state: ClientGameState): Record<string, unknown> | null {
  const cardId = card.id;
  if (isRent(card) && isNoMercy(state.settings)) {
    return t.rents.some((r) => r.color === aim.color) ? { action: "rent", cardId, color: aim.color } : null;
  }
  const target = t.players.some((p) => p.id === aim.player) ? aim.player : null;
  const owner = t.cards.find((x) => x.cards.some((c) => c.id === aim.theirs))?.player.id;
  switch (card.type) {
    case CardType.SlyDeal:
      return owner ? { action: "slyDeal", cardId, targetPlayerId: owner, targetCardId: aim.theirs } : null;
    case CardType.ForceDeal:
      return owner && t.myCards.some((c) => c.id === aim.mine)
        ? { action: "forceDeal", cardId, myCardId: aim.mine, targetPlayerId: owner, targetCardId: aim.theirs } : null;
    case CardType.DealBreaker:
      return t.sets.some((x) => x.player.id === aim.player && x.sets.some((s) => s.color === aim.color))
        ? { action: "dealBreaker", cardId, targetPlayerId: aim.player, targetSetColor: aim.color } : null;
    case CardType.DebtCollector:
      return t.players.some((p) => p.id === aim.player) ? { action: "debtCollector", cardId, targetPlayerId: aim.player } : null;
    case CardType.RentDual:
      return t.rents.some((r) => r.color === aim.color) ? { action: "rentDual", cardId, color: aim.color } : null;
    case CardType.RentWild:
      return t.rents.some((r) => r.color === aim.color) && t.players.some((p) => p.id === aim.player)
        ? { action: "rentWild", cardId, color: aim.color, targetPlayerId: aim.player } : null;
    case CardType.House:
    case CardType.Hotel:
      return t.mySets.some((s) => s.color === aim.color)
        ? { action: card.type === CardType.House ? "house" : "hotel", cardId, setColor: aim.color } : null;
    case CardType.ForcedDebt:
    case CardType.Yoink:
    case CardType.Repossession:
    case CardType.TaxCollector:
    case CardType.UnfairTrade:
      return target ? { action: card.type, cardId, targetPlayerId: target } : null;
    case CardType.ToughLuck:
      return target && aim.category ? { action: card.type, cardId, targetPlayerId: target, category: aim.category } : null;
    case CardType.Shack:
      return t.mySets.some((s) => s.color === aim.color) ? { action: "shack", cardId, setColor: aim.color } : null;
    case CardType.Heist:
    case CardType.MarketCrash: {
      const picks = Object.fromEntries(t.piles.flatMap(({ player, cards }) => cards.filter((c) => c.id === aim.picks?.[player.id]).map((c) => [player.id, c.id])));
      return t.piles.length && Object.keys(picks).length === t.piles.length ? { action: card.type, cardId, picks } : null;
    }
    case CardType.SuperSlyDeal:
      return aim.color && t.piles.some((p) => p.cards.some((c) => c.colors?.includes(aim.color!))) ? { action: "superSlyDeal", cardId, color: aim.color } : null;
    default: return null;
  }
}

export interface Payment {
  /** Cards that can be given, cheapest money first, then properties. */
  bank: Card[];
  lands: Card[];
  /** Everything on the table together. */
  worth: number;
  total: number;
  /** More than was asked. There is no change. */
  spare: number;
  /** Everything has to go, because it does not cover the bill. */
  short: boolean;
  ready: boolean;
}

export function payment(me: ClientPlayer, due: number, picked: string[]): Payment {
  const bank = me.bank.filter((c) => c.value > 0).sort((a, b) => a.value - b.value);
  const lands = me.properties.flatMap(setCards).filter((c) => c.value > 0);
  const all = [...bank, ...lands];
  const sum = (cards: Card[]) => cards.reduce((n, c) => n + c.value, 0);
  const chosen = all.filter((c) => picked.includes(c.id));
  const worth = sum(all);
  const total = sum(chosen);
  const short = worth <= due;
  return { bank, lands, worth, total, spare: total - due, short, ready: worth === 0 || (short ? chosen.length === all.length : total >= due) };
}

/** A card taken out of the hand and what has been decided about it. */
export interface Play {
  key: string;
  id: string;
  /** `repay`: it is about to be given away for a debt. */
  stage: "look" | "aim" | "repay";
  aim: Aim;
  doublers: string[];
}

/** Doublers in hand that there are still plays for. */
export function doublersFor(state: ClientGameState, me: ClientPlayer) {
  const left = state.settings.movesPerTurn - (state.turn?.cardsPlayed ?? 0);
  return (me.hand ?? []).filter((c) => c.type === CardType.DoubleTheRent).slice(0, Math.max(0, left - 1));
}

export function rentNow(state: ClientGameState, targets: Targets, play: Pick<Play, "aim" | "doublers">) {
  const rent = targets.rents.find((r) => r.color === play.aim.color)?.rent ?? 0;
  return rent * (state.turn?.rentMultiplier ?? 1) * 2 ** play.doublers.length;
}
