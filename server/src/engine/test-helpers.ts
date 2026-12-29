import { GameEngine } from "./game-engine.ts";
import {
  CardType,
  PropertyColor,
  SET_SIZE,
  type Card,
  type GameSettings,
  type GameState,
  type Player,
  type PropertySet,
} from "../models/types.ts";

/** Shared builders for the regression tests. */

let nextId = 0;

export function card(
  type: CardType,
  value = 1,
  colors?: PropertyColor[],
): Card {
  return { id: `t${++nextId}`, type, value, colors };
}

export const money = (value: number) => card(CardType.Money, value);
export const jsn = () => card(CardType.JustSayNo, 4);
export const property = (color: PropertyColor, value = 2) =>
  card(CardType.Property, value, [color]);
export const rainbow = () =>
  card(CardType.PropertyWildcard, 0, Object.values(PropertyColor));

export function pile(color: PropertyColor, cards: Card[]): PropertySet {
  return { color, cards, house: null, hotel: null };
}

export function fullSet(color: PropertyColor): PropertySet {
  return pile(
    color,
    Array.from({ length: SET_SIZE[color] }, () => property(color)),
  );
}

/** A started game where everybody holds one 1M note and nothing else. */
export function game(count: number, settings: Partial<GameSettings> = {}) {
  const engine = new GameEngine();
  const state = engine.createGame("000000");
  state.settings = { ...state.settings, turnTimer: 0, ...settings };
  const players = Array.from({ length: count }, (_, i) =>
    engine.addPlayer(state, "ABCDEF"[i]!),
  );
  engine.startGame(state);
  for (const p of players) p.hand = [money(1)];
  return { engine, state, players };
}

/** `count(...)` before and after must match, or cards were lost or cloned. */
export function countCards(state: GameState): number {
  return (
    state.deck.length +
    state.discardPile.length +
    state.players.reduce((n, p) => n + held(p), 0)
  );
}

function held(p: Player): number {
  return (
    p.hand.length +
    p.bank.length +
    p.properties.reduce(
      (n, s) =>
        n +
        s.cards.length +
        (s.house ? 1 : 0) + (s.hotel ? 1 : 0) +
        (s.shack ? 1 : 0),
      0,
    )
  );
}

export function bankTotal(p: Player): number {
  return p.bank.reduce((n, c) => n + c.value, 0);
}
