// What a card still needs before it can be played, and what may be chosen for
// it. Kept apart from every view, so a sheet, a house or a pile can all ask.
import { CardType, PropertyColor, type Card, type ClientGameState, type ClientPlayer, type PropertySet } from "../../types/game";
import { calculateRent } from "../../utils/rent-calculator";
import { COLORS, buildableSets, fullSets, looseCards, setCards } from "./rules";

export type Need = "mine" | "theirs" | "player" | "theirSet" | "mySet" | "rentColor" | "cardColor";

export interface Aim {
  /** My card to hand over. */
  mine?: string;
  /** Their card to take. */
  theirs?: string;
  player?: string;
  color?: PropertyColor;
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
};
export const needsOf = (card: Card): Need[] => NEEDS[card.type] ?? [];

export interface Targets {
  players: ClientPlayer[];
  /** Cards that may be taken, by owner. */
  cards: { player: ClientPlayer; cards: Card[] }[];
  myCards: Card[];
  sets: { player: ClientPlayer; sets: PropertySet[] }[];
  mySets: PropertySet[];
  /** Colours rent can be asked for, dearest first. */
  rents: { color: PropertyColor; rent: number }[];
}

export function targetsFor(card: Card, state: ClientGameState, me: ClientPlayer): Targets {
  const players = state.players.filter((p) => p.id !== me.id && p.connected !== false);
  return {
    players,
    cards: players.map((player) => ({ player, cards: looseCards(player) })).filter((x) => x.cards.length > 0),
    myCards: looseCards(me),
    sets: players.map((player) => ({ player, sets: fullSets(player) })).filter((x) => x.sets.length > 0),
    mySets: buildableSets(me, card.type, state.settings),
    rents: (card.type === CardType.RentWild ? COLORS : (card.colors ?? []))
      .map((color) => ({ color, rent: calculateRent(me, color) }))
      .filter((o) => o.rent > 0)
      .sort((a, b) => b.rent - a.rent),
  };
}

/** The only possible answers, filled in so nobody has to tap them. */
export function presetAim(card: Card, t: Targets): Aim {
  const needs = needsOf(card);
  return {
    player: needs.includes("player") && t.players.length === 1 ? t.players[0].id : undefined,
    color: needs.includes("rentColor") && t.rents.length === 1 ? t.rents[0].color
      : needs.includes("mySet") && t.mySets.length === 1 ? t.mySets[0].color : undefined,
  };
}

/** The message for the server, or null while something is still missing. */
export function aimPayload(card: Card, aim: Aim, t: Targets): Record<string, unknown> | null {
  const cardId = card.id;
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
  stage: "look" | "aim";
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
