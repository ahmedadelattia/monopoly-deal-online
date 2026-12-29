import { describe, expect, it } from "bun:test";
import {
  CardType,
  PropertyColor as C,
  toClientState,
  type GameEvent,
  type GameState,
  type PlayActionPayload,
  type Player,
} from "../models/types.ts";
import type { GameEngine } from "./game-engine.ts";
import {
  card,
  fullSet,
  game,
  jsn,
  money,
  pile,
  property,
} from "./test-helpers.ts";

/** Events since `from`, without the bookkeeping fields. */
function since(state: GameState, from: number) {
  return state
    .events!.filter((e) => e.id > from)
    .map(({ id, at, ...rest }) => JSON.parse(JSON.stringify(rest)) as GameEvent);
}

function play(
  engine: GameEngine,
  state: GameState,
  player: Player,
  type: CardType,
  rest: Record<string, unknown>,
  colors?: C[],
) {
  const played = card(type, 3, colors);
  player.hand.push(played);
  engine.playActionCard(state, player.id, {
    ...rest,
    cardId: played.id,
  } as PlayActionPayload);
  return played;
}

describe("events", () => {
  it("show who paid what to whom, and why", () => {
    const { engine, state, players } = game(3);
    const [a, b, c] = players as [Player, Player, Player];
    a.properties = [fullSet(C.DarkBlue)];
    const ten = money(10);
    b.bank = [ten];
    c.hand.push(jsn());
    const from = state.lastEventId!;
    const rent = play(
      engine, state, a, CardType.RentDual,
      { action: "rentDual", color: C.DarkBlue }, [C.DarkBlue, C.Green],
    );
    expect(state.turn!.pendingAction!.color).toBe(C.DarkBlue);
    engine.respondPayWithCards(state, b.id, [ten.id]);
    const no = c.hand.at(-1)!;
    engine.respondJustSayNo(state, c.id);

    expect(since(state, from)).toEqual([
      { kind: "played", actorId: a.id, cards: [rent], color: C.DarkBlue },
      { kind: "rentCharged", actorId: a.id, color: C.DarkBlue, amount: 8,
        parts: { base: 8 } },
      { kind: "payment", actorId: b.id, targetId: a.id, cards: [ten],
        amount: 10, owed: 8, reason: "rent" },
      { kind: "justSayNo", actorId: c.id, targetId: a.id, cards: [no] },
    ] as unknown as GameEvent[]);
  });

  it("report a debt that could not be paid as a payment of nothing", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    play(engine, state, a, CardType.DebtCollector, {
      action: "debtCollector", targetPlayerId: b.id });
    engine.respondAcceptAction(state, b.id);
    expect(state.events!.slice(-2)).toMatchObject([
      { kind: "debtCharged", actorId: a.id, targetId: b.id, amount: 5 },
      { kind: "payment", actorId: b.id, targetId: a.id, cards: [], amount: 0,
        owed: 5, reason: "debtCollector" },
    ]);
  });

  it("name the cards that change hands in the three deals", () => {
    const { engine, state, players } = game(2, { movesPerTurn: 5 });
    const [a, b] = players as [Player, Player];
    const mine = property(C.Red);
    const swapped = property(C.Green);
    const stolen = property(C.Orange);
    const full = { ...fullSet(C.Brown), house: card(CardType.House, 3) };
    a.properties = [pile(C.Red, [mine])];
    b.properties = [pile(C.Green, [swapped]), pile(C.Orange, [stolen]), full];
    const target = { targetPlayerId: b.id };

    play(engine, state, a, CardType.ForceDeal, { action: "forceDeal",
      ...target, myCardId: mine.id, targetCardId: swapped.id });
    engine.respondAcceptAction(state, b.id);
    expect(state.events!.at(-1)).toMatchObject({
      kind: "forceDeal", actorId: a.id, targetId: b.id, cards: [swapped, mine] });

    play(engine, state, a, CardType.SlyDeal, { action: "slyDeal",
      ...target, targetCardId: stolen.id });
    engine.respondAcceptAction(state, b.id);
    expect(state.events!.at(-1)).toMatchObject({
      kind: "slyDeal", actorId: a.id, targetId: b.id, cards: [stolen] });

    play(engine, state, a, CardType.DealBreaker, { action: "dealBreaker",
      ...target, targetSetColor: C.Brown });
    engine.respondAcceptAction(state, b.id);
    expect(state.events!.at(-1)).toMatchObject({
      kind: "dealBreaker", actorId: a.id, targetId: b.id, color: C.Brown,
      cards: [...full.cards, full.house] });
  });

  it("never reveal which cards were drawn", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    const from = state.lastEventId!;
    play(engine, state, a, CardType.PassGo, { action: "passGo" });
    engine.endTurn(state, a.id);
    expect(since(state, from).slice(1)).toEqual([
      { kind: "drew", actorId: a.id, amount: 2 },
      { kind: "turnStarted", actorId: b.id },
      { kind: "drew", actorId: b.id, amount: 2 },
    ] as unknown as GameEvent[]);

    const seen = JSON.stringify(toClientState(state, a.id).events);
    for (const hidden of [...a.hand, ...b.hand, ...state.deck]) {
      expect(seen).not.toContain(`"${hidden.id}"`);
    }
  });

  it("keep the latest 40, with ids that never repeat across games", () => {
    const { engine, state } = game(2);
    for (let i = 0; i < 40; i++) {
      state.players.forEach((p) => (p.hand = []));
      engine.endTurn(state, state.turn!.playerId);
    }
    const events = toClientState(state, "").events;
    expect(events).toHaveLength(40);
    const ids = events.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    engine.finishGame(state, state.players[0]!.id);
    expect(state.events!.at(-1)).toMatchObject({ kind: "won" });
    engine.rematchGame(state);
    expect(state.events![0]!.id).toBeGreaterThan(ids.at(-1)!);
  });

  it("record banking and discarding", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    a.hand = Array.from({ length: 9 }, () => money(1));
    const [first, second] = a.hand;
    engine.playCardToBank(state, a.id, first!.id);
    engine.discardCards(state, a.id, [second!.id]);
    expect(state.events!.slice(-2)).toMatchObject([
      { kind: "banked", actorId: a.id, cards: [first] },
      { kind: "discarded", actorId: a.id, cards: [second] },
    ]);
  });
});
