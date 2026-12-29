import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import {
  CardType,
  GamePhase,
  PropertyColor as C,
  getOpenResponses,
  type PlayActionPayload,
  type Player,
} from "../models/types.ts";
import { BotPlayer } from "./bot.ts";
import { GameEngine } from "./game-engine.ts";
import {
  bankTotal,
  card,
  countCards,
  fullSet,
  game,
  jsn,
  money,
  pile,
  property,
  rainbow,
} from "./test-helpers.ts";

afterEach(() => {
  setSystemTime();
});

const notes = (n: number) => Array.from({ length: n }, () => money(1));

describe("discarding", () => {
  it("is refused at or under the hand limit", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    a.hand = notes(7);
    expect(() =>
      engine.discardCards(state, a.id, [a.hand[0]!.id]),
    ).toThrow("over the hand limit");
    expect(a.hand).toHaveLength(7);
  });

  it("takes at most the excess", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    a.hand = notes(9);
    const ids = a.hand.map((c) => c.id);
    expect(() => engine.discardCards(state, a.id, ids.slice(0, 3))).toThrow();
    expect(() =>
      engine.discardCards(state, a.id, [ids[0]!, ids[0]!]),
    ).toThrow();
    expect(a.hand).toHaveLength(9);
    engine.discardCards(state, a.id, ids.slice(0, 2));
    expect(a.hand).toHaveLength(7);
  });

  it("is refused while an action is pending", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    const birthday = card(CardType.Birthday, 2);
    a.hand = [...notes(9), birthday];
    engine.playActionCard(state, a.id, {
      action: "birthday",
      cardId: birthday.id,
    });
    expect(() =>
      engine.discardCards(state, a.id, [a.hand[0]!.id]),
    ).toThrow("pending");
  });

  it("does not stop an over-limit player from using their remaining plays", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    a.hand = notes(10);
    expect(() => engine.endTurn(state, a.id)).toThrow("Must discard");
    for (let i = 0; i < 3; i++) {
      engine.playCardToBank(state, a.id, a.hand[0]!.id);
    }
    expect(a.hand).toHaveLength(7);
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("keeps the turn open after the last play until the excess is gone", () => {
    const { engine, state, players } = game(2, { movesPerTurn: 1 });
    const [a, b] = players as [Player, Player];
    a.hand = notes(10);
    engine.playCardToBank(state, a.id, a.hand[0]!.id);
    expect(state.turn!.playerId).toBe(a.id);
    engine.discardCards(
      state,
      a.id,
      a.hand.slice(0, 2).map((c) => c.id),
    );
    engine.endTurn(state, a.id);
    expect(state.turn!.playerId).toBe(b.id);
  });

  it("throws away the least valuable cards when time runs out", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    const a = players[0]!;
    const deal = card(CardType.DealBreaker, 5);
    const wild = rainbow();
    a.hand = [deal, wild, jsn(), ...notes(4), money(3), money(2)];
    state.discardPile = [];
    setSystemTime(new Date(Date.now() + 31_000));
    engine.handleTurnTimeout(state);
    expect(state.discardPile.map((c) => c.value)).toEqual([1, 1]);
    expect(a.hand).toContain(deal);
    expect(a.hand).toContain(wild);
  });
});

describe("checks before a card is spent", () => {
  it("refuses targeting yourself with anything", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    const own = property(C.Red);
    a.properties = [pile(C.Red, [own]), fullSet(C.Brown)];
    const base = { targetPlayerId: a.id, targetCardId: own.id };
    const attempts: [CardType, Record<string, unknown>][] = [
      [CardType.SlyDeal, { action: "slyDeal", ...base }],
      [CardType.ForceDeal, { action: "forceDeal", myCardId: own.id, ...base }],
      [CardType.DealBreaker,
        { action: "dealBreaker", targetSetColor: C.Brown, ...base }],
      [CardType.DebtCollector, { action: "debtCollector", ...base }],
      [CardType.RentWild, { action: "rentWild", color: C.Red, ...base }],
    ];
    for (const [type, payload] of attempts) {
      const played = card(type, 3);
      a.hand = [played, money(1)];
      expect(() =>
        engine.playActionCard(state, a.id, {
          ...payload,
          cardId: played.id,
        } as PlayActionPayload),
      ).toThrow("target yourself");
      expect(a.hand).toContain(played);
      expect(state.turn!.pendingAction).toBeNull();
    }
  });

  it("refuses a sly deal on a card in a complete set or not on the table", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.properties = [fullSet(C.Brown)];
    const sly = card(CardType.SlyDeal, 3);
    a.hand.push(sly);
    for (const targetCardId of [b.properties[0]!.cards[0]!.id, "nope"]) {
      expect(() =>
        engine.playActionCard(state, a.id, {
          action: "slyDeal",
          cardId: sly.id,
          targetPlayerId: b.id,
          targetCardId,
        }),
      ).toThrow();
    }
    expect(a.hand).toContain(sly);
    expect(state.turn!.cardsPlayed).toBe(0);
  });

  it("refuses Double the Rent without a rent card that can follow it", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    a.properties = [pile(C.Red, [property(C.Red)])];
    const double = card(CardType.DoubleTheRent, 1);
    const play = () =>
      engine.playActionCard(state, a.id, {
        action: "doubleTheRent",
        cardId: double.id,
      });

    a.hand = [double, card(CardType.RentDual, 1, [C.Green, C.DarkBlue])];
    expect(play).toThrow("needs a rent card");

    a.hand = [double, card(CardType.RentDual, 1, [C.Red, C.Yellow])];
    state.turn!.cardsPlayed = 2; // no play left for the rent itself
    expect(play).toThrow("needs a rent card");
    expect(a.hand).toHaveLength(2);

    state.turn!.cardsPlayed = 1;
    play();
    expect(state.turn!.rentMultiplier).toBe(2);
  });
});

describe("the ten-colour wildcard", () => {
  it("cannot charge rent alone, but counts next to a real card", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    const rent = card(CardType.RentWild, 3);
    a.hand.push(rent);
    a.properties = [pile(C.DarkBlue, [rainbow()])];
    const play = () =>
      engine.playActionCard(state, a.id, {
        action: "rentWild",
        cardId: rent.id,
        color: C.DarkBlue,
        targetPlayerId: b.id,
      });
    expect(play).toThrow("no properties of that color");
    a.properties[0]!.cards.push(property(C.DarkBlue));
    play();
    expect(state.turn!.pendingAction!.amount).toBe(8);
  });

  it("cannot be banked", () => {
    const { engine, state, players } = game(2);
    const a = players[0]!;
    const wild = rainbow();
    a.hand.push(wild);
    expect(() => engine.playCardToBank(state, a.id, wild.id)).toThrow();
  });
});

describe("winning", () => {
  const twoSets = () => [fullSet(C.Brown), fullSet(C.Utility)];

  it("goes to whoever played the Force Deal that completes both", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    const red = property(C.Red);
    const green = property(C.Green);
    a.properties = [...twoSets(),
      pile(C.Green, [property(C.Green), property(C.Green)]), pile(C.Red, [red])];
    b.properties = [...twoSets(),
      pile(C.Red, [property(C.Red), property(C.Red)]), pile(C.Green, [green])];
    const deal = card(CardType.ForceDeal, 3);
    a.hand.push(deal);
    engine.playActionCard(state, a.id, {
      action: "forceDeal",
      cardId: deal.id,
      myCardId: red.id,
      targetPlayerId: b.id,
      targetCardId: green.id,
    });
    engine.respondAcceptAction(state, b.id);
    expect(state.winner).toBe(a.id);
  });

  it("ends the game: no more moves, and no new turn is dealt", () => {
    const { engine, state, players } = game(2, { movesPerTurn: 1 });
    const [a, b] = players as [Player, Player];
    a.properties = [...twoSets(), pile(C.DarkBlue, [property(C.DarkBlue)])];
    const last = property(C.DarkBlue);
    a.hand = [last, money(1)];
    engine.playCardToProperty(state, a.id, last.id, C.DarkBlue);
    expect(state.phase).toBe(GamePhase.Finished);
    expect(b.hand).toHaveLength(1);
    expect(() =>
      engine.playCardToBank(state, a.id, a.hand[0]!.id),
    ).toThrow("over");
  });

  it("can come from a payment on the last play of the turn", () => {
    const { engine, state, players } = game(2, { movesPerTurn: 1 });
    const [a, b] = players as [Player, Player];
    a.properties = [...twoSets(), pile(C.DarkBlue, [property(C.DarkBlue)])];
    b.properties = [pile(C.DarkBlue, [property(C.DarkBlue)])];
    const debt = card(CardType.DebtCollector, 3);
    a.hand.push(debt);
    engine.playActionCard(state, a.id, {
      action: "debtCollector",
      cardId: debt.id,
      targetPlayerId: b.id,
    });
    engine.respondPayWithCards(state, b.id, [b.properties[0]!.cards[0]!.id]);
    expect(state.winner).toBe(a.id);
    expect(b.hand).toHaveLength(1);
  });
});

describe("resigning", () => {
  it("puts everything the player held back into circulation", () => {
    const { engine, state, players } = game(3);
    const b = players[1]!;
    b.bank = [money(5)];
    b.properties = [{ ...fullSet(C.Brown), house: card(CardType.House, 3) }];
    const before = countCards(state);
    engine.resignPlayer(state, b.id);
    expect(countCards(state)).toBe(before);
    expect(b.bank).toHaveLength(0);
  });
});

describe("bots", () => {
  function botTurn(hand: ReturnType<typeof card>[], properties: Player["properties"] = []) {
    const g = game(2);
    const [bot, human] = g.players as [Player, Player];
    bot.isBot = true;
    bot.hand = hand;
    bot.properties = properties;
    g.state.discardPile = [];
    new BotPlayer(g.engine).playTurn(g.state, bot.id);
    return { ...g, bot, human };
  }

  it("bank money before Just Say No and Deal Breaker, and keep those two", () => {
    const no = jsn();
    const deal = card(CardType.DealBreaker, 5);
    const { bot } = botTurn([no, deal, money(2)]);
    expect(bankTotal(bot)).toBe(2);
    expect(bot.hand).toEqual([no, deal]);
  });

  it("do not waste Double the Rent on a colour they have nothing in", () => {
    const { state } = botTurn([
      card(CardType.DoubleTheRent, 1),
      card(CardType.RentDual, 1, [C.Red, C.Yellow]),
    ]);
    expect(state.discardPile).toHaveLength(0);
  });

  it("do not lose their turn to an unplayable wild rent", () => {
    const { bot } = botTurn(
      [card(CardType.RentWild, 3), money(5), money(4)],
      [pile(C.Unassigned, [rainbow()])],
    );
    expect(bankTotal(bot)).toBe(12);
  });

  it("sometimes say no to a big debt, but not when they have nothing to lose", () => {
    const nos = (bank: ReturnType<typeof card>[]) => {
      let count = 0;
      for (let i = 0; i < 200; i++) {
        const { engine, state, players } = game(2);
        const [a, bot] = players as [Player, Player];
        bot.isBot = true;
        bot.hand = [jsn()];
        bot.bank = [...bank];
        const debt = card(CardType.DebtCollector, 3);
        a.hand.push(debt);
        engine.playActionCard(state, a.id, {
          action: "debtCollector",
          cardId: debt.id,
          targetPlayerId: bot.id,
        });
        new BotPlayer(engine).respondToAction(state, bot.id);
        if (bot.hand.length === 0) count++;
      }
      return count;
    };
    expect(nos([money(10)])).toBeGreaterThan(50);
    expect(nos([])).toBe(0);
  });

  it("play on without freezing the table or losing cards", () => {
    let finished = 0;
    for (let i = 0; i < 100; i++) {
      const engine = new GameEngine();
      const state = engine.createGame("000000");
      for (let n = 0; n < 2 + (i % 5); n++) {
        engine.addPlayer(state, `Bot ${n}`).isBot = true;
      }
      engine.startGame(state);
      const total = countCards(state);
      const bot = new BotPlayer(engine);
      for (let step = 0; step < 3000; step++) {
        if (state.phase !== GamePhase.Playing) break;
        const turn = state.turn!;
        const place = turn.pendingWildcardAssignments?.[0];
        if (place) {
          engine.assignReceivedWildcard(
            state, place.playerId, place.cardId, place.availableColors[0]!);
        } else if (turn.pendingAction) {
          const waiting = getOpenResponses(turn.pendingAction)[0]!;
          bot.respondToAction(state, waiting.responderId);
        } else {
          bot.playTurn(state, turn.playerId);
        }
      }
      expect(state.turn!.pendingAction).toBeNull();
      expect(countCards(state)).toBe(total);
      if (state.phase === GamePhase.Finished) finished++;
    }
    // Bots can run each other into a stalemate, but only very rarely.
    expect(finished).toBeGreaterThan(95);
  });
});
