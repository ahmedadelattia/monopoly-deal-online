import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import type { GameEngine } from "./game-engine.ts";
import {
  CardType,
  GamePhase,
  PropertyColor as C,
  TurnPhase,
  type GameState,
  type Player,
} from "../models/types.ts";
import {
  card,
  fullSet,
  game,
  jsn,
  money,
  pile,
  property,
} from "./test-helpers.ts";

// ---------------------------------------------------------------------------
// The last play does not end a turn. Its player does, or the turn timer, or
// their leaving.
// ---------------------------------------------------------------------------

afterEach(() => {
  setSystemTime();
});

const later = (seconds: number) =>
  setSystemTime(new Date(Date.now() + seconds * 1000));

/** Charge everyone rent with the last play. */
function lastPlayIsRent(engine: GameEngine, state: GameState, a: Player) {
  state.turn!.cardsPlayed = state.settings.movesPerTurn - 1;
  a.properties = [fullSet(C.Brown)];
  const rent = card(CardType.RentDual, 1, [C.Brown, C.LightBlue]);
  a.hand.push(rent);
  engine.playActionCard(state, a.id, {
    action: "rentDual",
    cardId: rent.id,
    color: C.Brown,
  });
}

function spend(engine: GameEngine, state: GameState, a: Player) {
  a.hand.push(money(1), money(1), money(1));
  while (state.turn!.cardsPlayed < state.settings.movesPerTurn) {
    engine.playCardToBank(state, a.id, a.hand.at(-1)!.id);
  }
}

describe("after the last play", () => {
  for (const turnTimer of [0, 30]) {
    it(`the turn waits for End Turn (timer ${turnTimer || "off"})`, () => {
      const { engine, state, players } = game(3, { turnTimer });
      const [a, b] = players as [Player, Player];
      spend(engine, state, a);
      engine.updateTurnForPresence(state);
      expect(engine.handleTurnTimeout(state)).toBe(false);
      expect(state.turn!.playerId).toBe(a.id);
      expect(state.turn!.phase).toBe(TurnPhase.Play);
      engine.endTurn(state, a.id);
      expect(state.turn!.playerId).toBe(b.id);
      expect(state.turn!.cardsPlayed).toBe(0);
    });
  }

  it("the timer still ends it", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    // Dealt with the timer off, so give this turn a clock.
    state.turn!.expiresAt = Date.now() + 30_000;
    spend(engine, state, players[0]!);
    later(31);
    expect(engine.handleTurnTimeout(state)).toBe(true);
    expect(state.turn!.playerId).toBe(players[1]!.id);
  });

  it("no other card can be played or banked", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    spend(engine, state, a);
    const land = property(C.Red);
    const pass = card(CardType.PassGo, 1);
    a.hand.push(land, pass);
    const full = "maximum cards";
    expect(() => engine.playCardToBank(state, a.id, pass.id)).toThrow(full);
    expect(() =>
      engine.playCardToProperty(state, a.id, land.id, C.Red),
    ).toThrow(full);
    expect(() =>
      engine.playActionCard(state, a.id, { action: "passGo", cardId: pass.id }),
    ).toThrow(full);
    expect(a.hand).toContain(land);
  });

  it("wildcards can still be moved, unless a flip costs a play", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    const wild = card(CardType.PropertyWildcard, 3, [C.Red, C.Yellow]);
    a.properties = [pile(C.Red, [wild])];
    spend(engine, state, a);
    engine.rearrangeProperty(state, a.id, wild.id, C.Yellow);
    expect(a.properties[0]!.color).toBe(C.Yellow);
    expect(state.turn!.playerId).toBe(a.id);
    state.settings.wildcardFlipCountsAsMove = true;
    expect(() =>
      engine.rearrangeProperty(state, a.id, wild.id, C.Red),
    ).toThrow("maximum cards");
    expect(a.properties[0]!.color).toBe(C.Yellow);
    expect(state.turn!.cardsPlayed).toBe(3);
  });

  it("moving a wildcard into a winning set ends the game", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    const wild = card(CardType.PropertyWildcard, 1, [C.LightBlue, C.Brown]);
    a.properties = [
      fullSet(C.Red),
      fullSet(C.Yellow),
      pile(C.Brown, [property(C.Brown)]),
      pile(C.LightBlue, [wild]),
    ];
    spend(engine, state, a);
    engine.rearrangeProperty(state, a.id, wild.id, C.Brown);
    expect(state.phase).toBe(GamePhase.Finished);
    expect(state.winner).toBe(a.id);
  });
});

describe("a last play that others answer", () => {
  it("comes back to its player once every payer has paid", () => {
    const { engine, state, players } = game(4);
    const [a, b, c, d] = players as [Player, Player, Player, Player];
    for (const p of [b, c, d]) p.bank = [money(2)];
    lastPlayIsRent(engine, state, a);
    for (const p of [c, b, d]) {
      expect(state.turn!.phase).toBe(TurnPhase.ActionPending);
      expect(() => engine.endTurn(state, a.id)).toThrow("pending");
      engine.respondPayWithCards(state, p.id, [p.bank[0]!.id]);
    }
    expect(state.turn!.playerId).toBe(a.id);
    expect(state.turn!.phase).toBe(TurnPhase.Play);
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("comes back after a Just Say No", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.hand = [jsn()];
    b.bank = [money(5)];
    lastPlayIsRent(engine, state, a);
    engine.respondJustSayNo(state, b.id);
    if (state.turn!.pendingAction) engine.respondAcceptAction(state, a.id);
    expect(b.bank).toHaveLength(1);
    expect(state.turn!.playerId).toBe(a.id);
    expect(state.turn!.phase).toBe(TurnPhase.Play);
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("comes back after a wildcard it brought was placed", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.properties = [
      pile(C.Red, [card(CardType.PropertyWildcard, 3, [C.Red, C.Yellow])]),
    ];
    lastPlayIsRent(engine, state, a);
    const wild = b.properties[0]!.cards[0]!;
    engine.respondPayWithCards(state, b.id, [wild.id]);
    expect(state.turn!.pendingWildcardAssignments).toHaveLength(1);
    engine.assignReceivedWildcard(state, a.id, wild.id, C.Yellow);
    expect(state.turn!.playerId).toBe(a.id);
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });
});

describe("ending it", () => {
  it("over the hand limit takes discarding first", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    a.hand = Array.from({ length: 6 }, () => money(2));
    spend(engine, state, a);
    a.hand.push(...Array.from({ length: 3 }, () => money(3)));
    const extra = a.hand.length - 7;
    expect(extra).toBeGreaterThan(0);
    expect(() => engine.endTurn(state, a.id)).toThrow("Must discard");
    engine.discardCards(
      state,
      a.id,
      a.hand.slice(0, extra).map((c) => c.id),
    );
    expect(state.turn!.playerId).toBe(a.id);
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("is not needed to win on the last play", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    a.properties = [
      fullSet(C.Red),
      fullSet(C.Yellow),
      pile(C.Brown, [property(C.Brown)]),
    ];
    state.turn!.cardsPlayed = 2;
    const last = property(C.Brown);
    a.hand.push(last);
    engine.playCardToProperty(state, a.id, last.id, C.Brown);
    expect(state.phase).toBe(GamePhase.Finished);
    expect(state.winner).toBe(a.id);
  });

  it("happens for a player who leaves", () => {
    const { engine, state, players } = game(3);
    spend(engine, state, players[0]!);
    engine.resignPlayer(state, players[0]!.id);
    expect(state.turn!.playerId).toBe(players[1]!.id);
  });

  it("happens for a player who dropped out and does not come back", () => {
    const { engine, state, players } = game(3);
    const [a, b] = players as [Player, Player];
    spend(engine, state, a);
    a.connected = false;
    later(5);
    expect(engine.updateTurnForPresence(state)).toBe(false);
    expect(state.turn!.playerId).toBe(a.id);
    later(20);
    expect(engine.updateTurnForPresence(state)).toBe(true);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("does not happen for a dropped player who still has plays", () => {
    const { engine, state, players } = game(3);
    players[0]!.connected = false;
    later(20);
    expect(engine.updateTurnForPresence(state)).toBe(false);
    expect(state.turn!.playerId).toBe(players[0]!.id);
  });
});
