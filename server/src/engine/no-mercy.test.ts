import { describe, expect, test } from "bun:test";
import { GameEngine } from "./game-engine.ts";
import { NO_MERCY_MONEY, createNoMercyDeck } from "./deck.ts";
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
import {
  type Card,
  CardType,
  GamePhase,
  type GameSettings,
  type GameState,
  NO_MERCY_SETTINGS,
  type Player,
  PropertyColor,
  TurnPhase,
  isSetComplete,
  toClientState,
} from "../models/types.ts";

const { Brown, LightBlue, Pink, Orange, Red, Yellow, Green, DarkBlue } =
  PropertyColor;
const { Railroad, Utility, Unassigned } = PropertyColor;

const wild = (...colors: PropertyColor[]) =>
  card(CardType.PropertyWildcard, 2, colors);
const shack = () => card(CardType.Shack, 3);
const make = {
  rent: (a: PropertyColor, b: PropertyColor) => card(CardType.RentDual, 1, [a, b]),
  rentAny: () => card(CardType.RentWild, 3, Object.values(PropertyColor)),
  double: (a: PropertyColor, b: PropertyColor) =>
    card(CardType.DoubleRentDual, 1, [a, b]),
  doubleAny: () => card(CardType.DoubleRentWild, 3, Object.values(PropertyColor)),
};

/** A's turn, three plays left, everybody holding a single 1M note. */
function noMercy(count = 3, settings: Partial<GameSettings> = {}) {
  const g = game(count, { mode: "noMercy", ...NO_MERCY_SETTINGS, ...settings });
  const [A, B, C, D] = g.players as [Player, Player, Player, Player];
  const rules = g.engine.noMercy;
  const { engine, state } = g;
  return {
    ...g,
    A,
    B,
    C,
    D,
    rules,
    /** Put a card in A's hand and play it. */
    play(c: Card, payload: object, by = A) {
      by.hand.push(c);
      engine.playActionCard(state, by.id, { cardId: c.id, ...payload } as any);
      return c;
    },
    events: (kind: string) => state.events!.filter((e) => e.kind === kind),
    /** End A's turn and make it `p`'s, with these debts falling due. */
    turnOf(p: Player) {
      while (state.turn!.playerId !== p.id) {
        const current = state.players.find((x) => x.id === state.turn!.playerId)!;
        current.hand = current.hand.slice(0, 5);
        engine.endTurn(state, current.id);
      }
    },
  };
}

function owe(debtor: Player, ...holders: Player[]): void {
  debtor.debtChips = [0, 1, 2].map((i) => holders[i]?.id ?? null);
}

const colorsOf = (p: Player) => p.properties.map((s) => s.color);
const ids = (cards: Card[]) => cards.map((c) => c.id).sort();
const table = (p: Player) => p.properties.flatMap((s) => s.cards);

describe("No Mercy: the deck", () => {
  const deck = createNoMercyDeck();
  const count = (type: CardType) => deck.filter((c) => c.type === type).length;

  test("has 115 cards, each its own", () => {
    expect(deck).toHaveLength(115);
    expect(new Set(deck.map((c) => c.id)).size).toBe(115);
  });

  test("has the right number and value of every card", () => {
    const expected: [CardType, number, number][] = [
      [CardType.DealBreaker, 3, 3],
      [CardType.ForcedDebt, 3, 2],
      [CardType.GoAgain, 3, 1],
      [CardType.Heist, 3, 4],
      [CardType.JustSayNo, 5, 4],
      [CardType.MarketCrash, 3, 4],
      [CardType.PassGoGoGo, 4, 1],
      [CardType.Repossession, 2, 5],
      [CardType.Shack, 3, 3],
      [CardType.SuperSlyDeal, 3, 3],
      [CardType.TaxCollector, 2, 5],
      [CardType.ToughLuck, 3, 5],
      [CardType.UnfairTrade, 2, 4],
      [CardType.Yoink, 3, 2],
      [CardType.RentDual, 5, 1],
      [CardType.RentWild, 3, 3],
      [CardType.DoubleRentDual, 5, 1],
      [CardType.DoubleRentWild, 3, 3],
    ];
    for (const [type, n, value] of expected) {
      expect([type, count(type)]).toEqual([type, n]);
      expect(deck.find((c) => c.type === type)!.value).toBe(value);
    }
    expect(count(CardType.Money)).toBe(18);
    expect(count(CardType.Property)).toBe(28);
    expect(count(CardType.PropertyWildcard)).toBe(11);
    for (const [value, n] of Object.entries(NO_MERCY_MONEY)) {
      expect(
        deck.filter((c) => c.type === CardType.Money && c.value === +value),
      ).toHaveLength(n);
    }
  });

  test("has none of the cards it replaces", () => {
    for (const type of [
      CardType.House,
      CardType.Hotel,
      CardType.SlyDeal,
      CardType.ForceDeal,
      CardType.DebtCollector,
      CardType.Birthday,
      CardType.PassGo,
      CardType.DoubleTheRent,
    ]) {
      expect(count(type)).toBe(0);
    }
  });
});

describe("No Mercy: the room", () => {
  const room = (players: number) => {
    const engine = new GameEngine();
    const state = engine.createGame("000000");
    for (let i = 0; i < players; i++) engine.addPlayer(state, `P${i}`);
    return { engine, state };
  };

  test("locks the settings its rules fix, and leaves the pace alone", () => {
    const { engine, state } = room(2);
    engine.updateSettings(state, { setsToWin: 4, turnTimer: 60 });
    engine.updateSettings(state, { mode: "noMercy" });
    expect(state.settings).toMatchObject({ ...NO_MERCY_SETTINGS, turnTimer: 60 });
    engine.updateSettings(state, {
      setsToWin: 1,
      movesPerTurn: 5,
      turnTimer: 90,
      botSpeed: "fast",
    });
    expect(state.settings).toMatchObject({
      ...NO_MERCY_SETTINGS,
      turnTimer: 90,
      botSpeed: "fast",
    });
  });

  test("gives the host's own rules back afterwards", () => {
    const { engine, state } = room(2);
    engine.updateSettings(state, { setsToWin: 4, allowDuplicateSets: true });
    engine.updateSettings(state, { mode: "noMercy" });
    engine.updateSettings(state, { mode: "house" });
    expect(state.settings).toMatchObject({
      mode: "house",
      setsToWin: 4,
      allowDuplicateSets: true,
    });
  });

  test("goes straight to other rules the host picks by name", () => {
    const { engine, state } = room(2);
    engine.updateSettings(state, { setsToWin: 4 });
    engine.updateSettings(state, { mode: "noMercy" });
    engine.updateSettings(state, {
      mode: "house",
      setsToWin: 2,
      drawCardsPerTurn: 3,
    });
    expect(state.settings).toMatchObject({ setsToWin: 2, drawCardsPerTurn: 3 });
  });

  test("takes five players at most, also for a bot", () => {
    const { engine, state } = room(5);
    engine.updateSettings(state, { mode: "noMercy" });
    expect(() => engine.addPlayer(state, "Six")).toThrow("Game is full");
    expect(() => engine.addPlayer(state, "Bot", { isBot: true })).toThrow(
      "Game is full",
    );
  });

  test("cannot be chosen by six, who can still play by house rules", () => {
    const { engine, state } = room(6);
    expect(() => engine.updateSettings(state, { mode: "noMercy" })).toThrow(
      "up to 5",
    );
    expect(state.settings.mode).toBe("house");
    engine.startGame(state);
    expect(state.players[0]!.debtChips).toBeUndefined();
  });

  test("deals five cards and three chips each, and again for a rematch", () => {
    const { engine, state } = room(3);
    engine.updateSettings(state, { mode: "noMercy" });
    engine.startGame(state);
    expect(state.players.map((p) => p.hand.length)).toEqual([7, 5, 5]);
    expect(countCards(state)).toBe(115);
    owe(state.players[1]!, state.players[2]!);

    engine.finishGame(state, state.players[1]!.id);
    engine.rematchGame(state);
    expect(state.players.map((p) => p.debtChips)).toEqual(
      Array(3).fill([null, null, null]),
    );
    expect(countCards(state)).toBe(115);
    // The last winner starts.
    expect(state.turn!.playerId).toBe(state.players[1]!.id);

    engine.finishGame(state, state.players[0]!.id);
    engine.returnToLobby(state);
    expect(state.settings.mode).toBe("noMercy");
    expect(state.players[1]!.debtChips).toBeUndefined();
  });

  test("the cards of one mode mean nothing in the other", () => {
    const house = game(2);
    const heist = card(CardType.Heist, 4);
    house.players[0]!.hand.push(heist);
    expect(() =>
      house.engine.playActionCard(house.state, house.players[0]!.id, {
        action: "heist",
        cardId: heist.id,
        picks: {},
      }),
    ).toThrow("Unknown action");
    const g = noMercy(2);
    expect(() =>
      g.play(card(CardType.PassGo, 1), { action: "passGo" }),
    ).toThrow();
  });
});

describe("No Mercy: rent", () => {
  test("every rent card charges everybody else", () => {
    for (const rentCard of [make.rent(Red, Yellow), make.rentAny()]) {
      const g = noMercy(4);
      g.A.properties = [pile(Red, [property(Red), property(Red)])];
      g.play(rentCard, { action: "rent", color: Red });
      expect(g.state.turn!.pendingAction).toMatchObject({
        type: "rent",
        amount: 3,
        targetPlayerIds: [g.B.id, g.C.id, g.D.id],
      });
    }
  });

  test("a two-colour rent card only does its colours", () => {
    const g = noMercy();
    g.A.properties = [pile(Green, [property(Green)])];
    const c = make.rent(Red, Yellow);
    expect(() => g.play(c, { action: "rent", color: Green })).toThrow();
    expect(g.A.hand).toContain(c);
  });

  test("the Shack is added before Double Rent doubles", () => {
    const g = noMercy();
    g.A.properties = [{ ...pile(Red, [property(Red)]), shack: shack() }];
    g.play(make.double(Red, Yellow), { action: "rent", color: Red });
    expect(g.state.turn!.pendingAction!.amount).toBe((2 + 5) * 2);
    expect(g.events("rentCharged")[0]!.doubled).toBe(true);
    // Whoever pays is told how the sum came about.
    const parts = { base: 2, shack: 5, times: 2 };
    expect(g.state.turn!.pendingAction!.parts).toEqual(parts);
    expect(g.events("rentCharged")[0]!.parts).toEqual(parts);
  });

  test("Double Rent of any colour works for railroads too", () => {
    const g = noMercy();
    g.A.properties = [fullSet(Railroad)];
    g.play(make.doubleAny(), { action: "rent", color: Railroad });
    expect(g.state.turn!.pendingAction!.amount).toBe(8);
  });
});

describe("No Mercy: paying", () => {
  function charged() {
    const g = noMercy(2);
    const pay = (...cards: Card[]) =>
      g.engine.respondPayWithCards(g.state, g.B.id, cards.map((c) => c.id));
    const yoink = () =>
      g.play(card(CardType.Yoink, 2), {
        action: "yoink",
        targetPlayerId: g.B.id,
      });
    return { ...g, pay, yoink };
  }

  test("Yoink! takes 10M, and there is no change", () => {
    const g = charged();
    const note = money(15);
    g.B.bank = [note, money(1)];
    g.yoink();
    g.pay(note);
    expect(bankTotal(g.A)).toBe(15);
    expect(bankTotal(g.B)).toBe(1);
    expect(g.B.debtChips).toEqual([null, null, null]);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("falling short costs everything and one chip, whatever is missing", () => {
    const g = charged();
    const all = [money(2), property(Red)];
    g.B.bank = [all[0]!];
    g.B.properties = [pile(Red, [all[1]!])];
    const total = countCards(g.state);
    g.yoink();
    expect(() => g.pay(all[0]!)).toThrow("pay more");
    g.pay(...all);
    expect(g.B.debtChips).toEqual([g.A.id, null, null]);
    expect(g.events("payment")[0]).toMatchObject({ debt: true, amount: 4 });
    expect(g.events("debtTaken")[0]).toMatchObject({
      actorId: g.A.id,
      targetId: g.B.id,
      reason: "yoink",
    });
    expect(countCards(g.state)).toBe(total + 1); // the Yoink! itself
  });

  test("debt cannot be chosen while there is enough to pay", () => {
    const g = charged();
    g.B.bank = [money(10)];
    g.yoink();
    expect(() => g.pay()).toThrow();
    expect(() => g.engine.respondAcceptAction(g.state, g.B.id)).toThrow();
    expect(g.B.debtChips).toEqual([null, null, null]);
  });

  test("with nothing at all, accepting is a chip", () => {
    const g = charged();
    g.yoink();
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.B.debtChips).toEqual([g.A.id, null, null]);
  });

  test("with no chips left, the rest is forgotten", () => {
    const g = charged();
    owe(g.B, g.A, g.A, g.A);
    const note = money(3);
    g.B.bank = [note];
    g.yoink();
    expect(() => g.pay()).toThrow();
    g.pay(note);
    expect(bankTotal(g.A)).toBe(3);
    expect(g.events("payment")[0]!.debt).toBeUndefined();
    expect(g.events("debtTaken")).toEqual([]);
  });

  test("an any-colour wild stays and cannot pay, even as the only card", () => {
    const g = charged();
    const any = rainbow();
    g.B.properties = [pile(Unassigned, [any])];
    g.yoink();
    expect(() => g.pay(any)).toThrow("cannot be used to pay");
    g.pay();
    expect(table(g.B)).toEqual([any]);
    expect(g.B.debtChips![0]).toBe(g.A.id);
  });

  test("the same card cannot be paid twice", () => {
    const g = charged();
    const note = money(5);
    g.B.bank = [note, money(5)];
    g.yoink();
    expect(() => g.pay(note, note)).toThrow("twice");
  });

  test("a Shack on the table is worth 3M and goes to the other's bank", () => {
    const g = charged();
    const hut = shack();
    const note = money(5);
    const more = money(2);
    g.B.bank = [note, more];
    g.B.properties = [{ ...fullSet(Brown), shack: hut }];
    g.yoink();
    g.pay(hut, note, more);
    expect(ids(g.A.bank)).toEqual(ids([hut, note, more]));
    expect(g.B.properties[0]!.shack).toBeNull();
    expect(table(g.B)).toHaveLength(2);
    expect(g.B.debtChips).toEqual([null, null, null]);
  });

  test("the Shack has to be paid with before going into debt", () => {
    const g = charged();
    const hut = shack();
    const single = property(Red, 3);
    g.B.properties = [{ ...pile(Red, [single]), shack: hut }];
    g.yoink();
    expect(() => g.pay(single)).toThrow("pay more");
    g.pay(single, hut);
    expect(g.A.bank).toEqual([hut]);
    expect(g.A.properties[0]!.shack ?? null).toBeNull();
    expect(g.B.debtChips![0]).toBe(g.A.id);
  });

  test("a single property takes its Shack along, and it stays on it", () => {
    const g = charged();
    const hut = shack();
    const single = property(Red, 3);
    const note = money(10);
    g.B.bank = [note];
    g.B.properties = [{ ...pile(Red, [single]), shack: hut }];
    g.yoink();
    g.pay(single, note);
    expect(g.A.properties).toMatchObject([{ color: Red, shack: hut }]);
    expect(g.B.properties).toEqual([]);
    expect(g.events("payment")[0]).toMatchObject({ amount: 13, along: [hut] });
  });

  test("paying with part of a group leaves the Shack", () => {
    const g = charged();
    const hut = shack();
    const [one, two] = [property(Red, 3), property(Red, 3)];
    const note = money(10);
    g.B.bank = [note];
    g.B.properties = [{ ...pile(Red, [one, two]), shack: hut }];
    g.yoink();
    g.pay(one, note);
    expect(g.B.properties).toMatchObject([{ cards: [two], shack: hut }]);
    expect(g.A.properties[0]!.shack ?? null).toBeNull();
  });

  test("a second Shack for the same colour goes to the bank", () => {
    const g = charged();
    const hut = shack();
    const single = property(Red, 3);
    const note = money(10);
    g.A.properties = [{ ...pile(Red, [property(Red)]), shack: shack() }];
    g.B.bank = [note];
    g.B.properties = [{ ...pile(Red, [single]), shack: hut }];
    g.yoink();
    g.pay(single, note);
    expect(g.A.properties).toHaveLength(1);
    expect(g.A.bank).toContain(hut);
  });

  test("a paid two-colour wild is for its new owner to turn", () => {
    const g = charged();
    const w = wild(Red, Yellow);
    const note = money(10);
    g.B.bank = [note];
    g.B.properties = [pile(Red, [w])];
    g.yoink();
    g.pay(w, note);
    expect(g.state.turn!.pendingWildcardAssignments).toHaveLength(1);
    g.engine.assignReceivedWildcard(g.state, g.A.id, w.id, Yellow);
    expect(colorsOf(g.A)).toEqual([Yellow]);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("the answer given for somebody spares sets and wastes nothing", () => {
    const g = charged();
    g.B.bank = [money(1), money(10)];
    g.B.properties = [fullSet(Brown)];
    g.yoink();
    g.engine.settleFor(g.state, g.B.id);
    expect(bankTotal(g.A)).toBe(10);
    expect(bankTotal(g.B)).toBe(1);
    expect(table(g.B)).toHaveLength(2);
  });
});

describe("No Mercy: properties, wilds and Shacks", () => {
  test("a Shack stands on any property, railroads and utilities included", () => {
    for (const color of [Railroad, Utility, Red]) {
      const g = noMercy();
      g.A.properties = [pile(color, [property(color)])];
      const before = g.engine.calculateRent(g.A, color);
      g.play(shack(), { action: "shack", setColor: color });
      expect(g.engine.calculateRent(g.A, color)).toBe(before + 5);
      expect(g.state.turn!.cardsPlayed).toBe(1);
    }
  });

  test("only one to a group, and only on a group you have", () => {
    const g = noMercy();
    g.A.properties = [{ ...pile(Red, [property(Red)]), shack: shack() }];
    const again = { action: "shack", setColor: Red };
    expect(() => g.play(shack(), again)).toThrow("already");
    expect(() => g.play(shack(), { action: "shack", setColor: Pink })).toThrow();
  });

  test("recolouring is free, but not in the middle of an action", () => {
    const g = noMercy();
    const w = wild(Red, Yellow);
    g.A.properties = [pile(Red, [w])];
    g.engine.rearrangeProperty(g.state, g.A.id, w.id, Yellow);
    expect(colorsOf(g.A)).toEqual([Yellow]);
    expect(g.state.turn!.cardsPlayed).toBe(0);
    g.play(card(CardType.Yoink, 2), { action: "yoink", targetPlayerId: g.B.id });
    expect(() =>
      g.engine.rearrangeProperty(g.state, g.A.id, w.id, Red),
    ).toThrow();
    expect(() =>
      g.engine.rearrangeProperty(g.state, g.B.id, w.id, Red),
    ).toThrow("Not your turn");
  });

  test("the last property under a Shack cannot turn away from it", () => {
    const g = noMercy();
    const w = wild(Red, Yellow);
    g.A.properties = [{ ...pile(Red, [w]), shack: shack() }];
    expect(() =>
      g.engine.rearrangeProperty(g.state, g.A.id, w.id, Yellow),
    ).toThrow("Shack");
    expect(colorsOf(g.A)).toEqual([Red]);
  });

  test("a set of two-colour wilds alone is complete", () => {
    const g = noMercy();
    g.A.properties = [
      pile(Pink, [wild(Pink, Orange), property(Pink)]),
    ];
    const w = wild(Pink, Orange);
    g.A.hand.push(w);
    g.engine.playCardToProperty(g.state, g.A.id, w.id, Pink);
    expect(isSetComplete(g.A.properties[0]!)).toBe(true);
  });

  test("any-colour wilds never stand alone, nor go past a full set", () => {
    const g = noMercy();
    const [one, two] = [rainbow(), rainbow()];
    g.A.hand.push(one, two);
    expect(() =>
      g.engine.playCardToProperty(g.state, g.A.id, one.id, Brown),
    ).toThrow();
    g.engine.playCardToProperty(g.state, g.A.id, one.id, null);
    g.engine.playCardToProperty(g.state, g.A.id, two.id, null);
    expect(g.A.properties).toMatchObject([{ color: Unassigned }]);
    g.A.properties.push(fullSet(Brown));
    expect(() =>
      g.engine.rearrangeProperty(g.state, g.A.id, one.id, Brown),
    ).toThrow();
  });

  test("an any-colour wild left alone goes back to waiting", () => {
    const g = noMercy(2);
    const real = property(DarkBlue, 4);
    const any = rainbow();
    g.B.properties = [pile(DarkBlue, [real, any])];
    g.play(card(CardType.MarketCrash, 4), {
      action: "marketCrash",
      picks: { [g.B.id]: real.id },
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.B.properties).toMatchObject([{ color: Unassigned, cards: [any] }]);
  });

  test("three full sets of three colours win; two of one colour do not", () => {
    const g = noMercy();
    g.A.properties = [fullSet(Red), fullSet(Brown), pile(Brown, [property(Brown)])];
    const second = property(Brown);
    g.A.hand.push(second);
    g.engine.playCardToProperty(g.state, g.A.id, second.id, Brown);
    expect(g.state.phase).toBe(GamePhase.Playing);

    g.A.properties.push(pile(DarkBlue, [property(DarkBlue)]));
    owe(g.A, g.B);
    const last = property(DarkBlue);
    g.A.hand.push(last);
    g.engine.playCardToProperty(g.state, g.A.id, last.id, DarkBlue);
    expect(g.state.winner).toBe(g.A.id);
  });
});

describe("No Mercy: the cards", () => {
  test("Deal Breaker takes a full set with its Shack", () => {
    const g = noMercy(2);
    const hut = shack();
    g.B.properties = [{ ...fullSet(Red), shack: hut }];
    g.play(card(CardType.DealBreaker, 3), {
      action: "dealBreaker",
      targetPlayerId: g.B.id,
      targetSetColor: Red,
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.A.properties).toMatchObject([{ color: Red, shack: hut }]);
    expect(g.A.properties[0]!.cards).toHaveLength(3);
    expect(g.B.properties).toEqual([]);
  });

  test("Forced Debt takes an unused chip", () => {
    const g = noMercy(2);
    const forced = () =>
      g.play(card(CardType.ForcedDebt, 2), {
        action: "forcedDebt",
        targetPlayerId: g.B.id,
      });
    forced();
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.B.debtChips).toEqual([g.A.id, null, null]);
    owe(g.B, g.A, g.A, g.A);
    expect(forced).toThrow("no debt chip left");
  });

  test("Go Again ends the turn and starts another, debts due", () => {
    const g = noMercy(2);
    owe(g.A, g.B);
    g.play(card(CardType.GoAgain, 1), { action: "goAgain" });
    expect(g.state.turn).toMatchObject({ playerId: g.A.id, cardsPlayed: 0 });
    expect(g.A.hand).toHaveLength(3); // the 1M note and two new cards
    expect(g.rules.debtsDue(g.state)).toHaveLength(1);
  });

  test("Go Again waits for the hand to be down to seven", () => {
    const g = noMercy(2);
    g.A.hand = Array.from({ length: 9 }, () => money(1));
    const first = g.state.turn;
    g.play(card(CardType.GoAgain, 1), { action: "goAgain" });
    expect(g.state.turn).toBe(first);
    expect(() =>
      g.engine.playCardToBank(g.state, g.A.id, g.A.hand[0]!.id),
    ).toThrow();
    g.engine.discardCards(g.state, g.A.id, [g.A.hand[0]!.id]);
    expect(g.state.turn).toBe(first);
    g.engine.discardCards(g.state, g.A.id, [g.A.hand[0]!.id]);
    expect(g.state.turn).not.toBe(first);
    expect(g.state.turn!.playerId).toBe(g.A.id);
  });

  test("Heist takes one bank card of choice from everybody with a bank", () => {
    const g = noMercy(4);
    const [five, ten] = [money(5), money(10)];
    g.B.bank = [five, money(1)];
    g.C.bank = [ten];
    const heist = card(CardType.Heist, 4);
    expect(() =>
      g.play(heist, { action: "heist", picks: { [g.B.id]: five.id } }),
    ).toThrow("from each player");
    g.A.hand.pop();
    g.play(heist, {
      action: "heist",
      picks: { [g.B.id]: five.id, [g.C.id]: ten.id },
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    g.engine.respondAcceptAction(g.state, g.C.id);
    expect(bankTotal(g.A)).toBe(15);
    expect(bankTotal(g.B)).toBe(1);
    // D has nothing: no card, and no chip either.
    expect(g.D.debtChips).toEqual([null, null, null]);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("Market Crash reaches into complete sets and leaves the Shack", () => {
    const g = noMercy(3);
    const hut = shack();
    g.B.properties = [{ ...fullSet(Red), shack: hut }];
    const other = property(Pink);
    g.C.properties = [pile(Pink, [other])];
    const pick = g.B.properties[0]!.cards[1]!;
    g.play(card(CardType.MarketCrash, 4), {
      action: "marketCrash",
      picks: { [g.B.id]: pick.id, [g.C.id]: other.id },
    });
    g.engine.respondAcceptAction(g.state, g.C.id);
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(ids(table(g.A))).toEqual(ids([pick, other]));
    expect(g.B.properties).toMatchObject([{ shack: hut }]);
    expect(table(g.B)).toHaveLength(2);
  });

  test("Market Crash on the last property brings the Shack", () => {
    const g = noMercy(2);
    const hut = shack();
    const w = wild(Pink, Orange);
    g.B.properties = [{ ...pile(Pink, [w]), shack: hut }];
    g.play(card(CardType.MarketCrash, 4), {
      action: "marketCrash",
      picks: { [g.B.id]: w.id },
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    // Under a Shack a wild keeps its colour, so there is nothing to ask.
    expect(g.A.properties).toMatchObject([{ color: Pink, shack: hut }]);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("Pass Go, Go, Go! draws up to seven and no further", () => {
    const g = noMercy(2);
    g.play(card(CardType.PassGoGoGo, 1), { action: "passGoGoGo" });
    expect(g.A.hand).toHaveLength(7);
    expect(() =>
      g.play(card(CardType.PassGoGoGo, 1), { action: "passGoGoGo" }),
    ).toThrow("full");
  });

  test("drawing on reshuffles the discard pile", () => {
    const g = noMercy(2);
    g.state.discardPile.push(...g.state.deck.splice(0));
    g.play(card(CardType.PassGoGoGo, 1), { action: "passGoGoGo" });
    expect(g.A.hand).toHaveLength(7);
    expect(g.state.discardPile).toEqual([]);
  });

  test("Super Sly Deal takes a colour from everybody, wilds included", () => {
    const g = noMercy(3);
    const full = fullSet(Orange);
    const hut = shack();
    const asPink = wild(Pink, Orange);
    const any = rainbow();
    const safe = property(Green);
    g.B.properties = [{ ...full, shack: hut }];
    g.C.properties = [
      pile(Pink, [asPink]),
      pile(Unassigned, [any]),
      pile(Green, [safe]),
    ];
    g.play(card(CardType.SuperSlyDeal, 3), {
      action: "superSlyDeal",
      color: Orange,
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    g.engine.respondAcceptAction(g.state, g.C.id);
    expect(ids(table(g.A))).toEqual(ids([...full.cards, asPink, any]));
    expect(g.A.properties.find((s) => s.shack)!.color).toBe(Orange);
    expect(table(g.C)).toEqual([safe]);
    expect(g.B.properties).toEqual([]);
  });

  test("Super Sly Deal needs a colour somebody has", () => {
    const g = noMercy(3);
    g.A.properties = [pile(Red, [property(Red)])];
    g.B.properties = [pile(Green, [property(Green)])];
    const sly = card(CardType.SuperSlyDeal, 3);
    for (const color of [Red, Pink, Unassigned, "nonsense"]) {
      expect(() => g.play(sly, { action: "superSlyDeal", color })).toThrow();
      expect(g.A.hand.pop()).toBe(sly);
    }
    expect(g.state.turn!.cardsPlayed).toBe(0);
  });

  test("Unfair Trade swaps the whole banks, unless yours is empty", () => {
    const g = noMercy(2);
    const trade = { action: "unfairTrade", targetPlayerId: g.B.id };
    g.B.bank = [money(10), money(5)];
    expect(() => g.play(card(CardType.UnfairTrade, 4), trade)).toThrow();
    g.A.bank = [money(1)];
    g.play(card(CardType.UnfairTrade, 4), trade);
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(bankTotal(g.A)).toBe(15);
    expect(bankTotal(g.B)).toBe(1);
  });

  test("a card aimed at yourself is refused", () => {
    const g = noMercy(2);
    expect(() =>
      g.play(card(CardType.Yoink, 2), {
        action: "yoink",
        targetPlayerId: g.A.id,
      }),
    ).toThrow("yourself");
  });
});

describe("No Mercy: Tough Luck", () => {
  function struck(category: string) {
    const g = noMercy(3);
    const hand = {
      property: [property(Red), wild(Pink, Orange), rainbow()],
      money: [money(5), money(1)],
      action: [shack(), make.rent(Red, Yellow), card(CardType.Heist, 4)],
    };
    g.B.hand = Object.values(hand).flat();
    g.play(card(CardType.ToughLuck, 5), {
      action: "toughLuck",
      targetPlayerId: g.B.id,
      category,
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    return { ...g, taken: hand[category as keyof typeof hand] };
  }

  test("takes every card of the type, straight into the hand", () => {
    for (const category of ["property", "money", "action"]) {
      const g = struck(category);
      for (const c of g.taken) expect(g.A.hand).toContain(c);
      expect(g.B.hand).toHaveLength(8 - g.taken.length);
    }
  });

  test("only the two of them learn which cards", () => {
    const g = struck("action");
    const seenBy = (id: string) => toClientState(g.state, id);
    const event = (id: string) =>
      seenBy(id).events.find((e) => e.kind === "toughLuck")!;
    for (const p of [g.A, g.B]) {
      expect(ids(event(p.id).cards!)).toEqual(ids(g.taken));
    }
    for (const id of [g.C.id, ""]) {
      expect(event(id)).toMatchObject({ category: "action", amount: 3 });
      expect(event(id).cards).toBeUndefined();
      const text = JSON.stringify({ ...seenBy(id), players: seenBy(id).players });
      for (const c of g.taken) expect(text).not.toContain(`"${c.id}"`);
      expect(text).not.toContain("secret");
    }
  });
});

describe("No Mercy: Repossession and Tax Collector", () => {
  const repossess = (g: ReturnType<typeof noMercy>) =>
    g.play(card(CardType.Repossession, 5), {
      action: "repossession",
      targetPlayerId: g.B.id,
    });

  test("the target keeps one property and hands out the rest", () => {
    const g = noMercy(3);
    const [one, two, three] = [property(Red), property(Red), property(Green)];
    g.B.properties = [pile(Red, [one, two]), pile(Green, [three])];
    repossess(g);
    expect(() => g.engine.respondAcceptAction(g.state, g.B.id)).toThrow();
    g.rules.giveAway(g.state, g.B.id, {
      keepCardId: three.id,
      gifts: { [one.id]: g.A.id, [two.id]: g.C.id },
    });
    expect(table(g.A)).toEqual([one]);
    expect(table(g.C)).toEqual([two]);
    expect(table(g.B)).toEqual([three]);
    expect(g.events("gaveAway")).toHaveLength(2);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("refuses anything but an exact division", () => {
    const g = noMercy(3);
    const [one, two, three] = [property(Red), property(Red), property(Green)];
    g.B.properties = [pile(Red, [one, two]), pile(Green, [three])];
    repossess(g);
    const give = (keepCardId: string, gifts: Record<string, string>) => () =>
      g.rules.giveAway(g.state, g.B.id, { keepCardId, gifts });
    const good = { [one.id]: g.A.id, [two.id]: g.C.id };
    expect(give("nope", good)).toThrow();
    expect(give(three.id, { [one.id]: g.A.id })).toThrow();
    expect(give(three.id, { ...good, [three.id]: g.A.id })).toThrow();
    expect(give(three.id, { ...good, [two.id]: g.B.id })).toThrow();
    expect(give(three.id, { ...good, extra: g.A.id })).toThrow();
    expect(table(g.B)).toHaveLength(3);
    expect(() =>
      g.rules.giveAway(g.state, g.C.id, { keepCardId: three.id, gifts: good }),
    ).toThrow();
  });

  test("a Shack leaves a broken set with one of its properties", () => {
    const g = noMercy(3);
    const hut = shack();
    const [one, two, three] = [property(Red), property(Red), property(Red)];
    const green = property(Green);
    g.B.properties = [
      { ...pile(Red, [one, two, three]), shack: hut },
      pile(Green, [green]),
    ];
    repossess(g);
    const give = (gifts: Record<string, string>) =>
      g.rules.giveAway(g.state, g.B.id, { keepCardId: three.id, gifts });
    const both = { [one.id]: g.A.id, [two.id]: g.A.id };
    // C gets no red property, so not the Shack either.
    expect(() =>
      give({ ...both, [green.id]: g.C.id, [hut.id]: g.C.id }),
    ).toThrow("own group");
    // Two possible players: it has to be said which.
    expect(() =>
      give({ [one.id]: g.A.id, [two.id]: g.C.id, [green.id]: g.C.id }),
    ).toThrow("own group");
    give({
      [one.id]: g.A.id,
      [two.id]: g.C.id,
      [green.id]: g.C.id,
      [hut.id]: g.C.id,
    });
    expect(g.C.properties.find((s) => s.color === Red)!.shack).toBe(hut);
    expect(g.B.properties).toMatchObject([{ cards: [three], shack: null }]);
  });

  test("with one player getting the group, the Shack simply follows", () => {
    const g = noMercy(3);
    const hut = shack();
    const single = property(Red);
    const green = property(Green);
    g.B.properties = [
      { ...pile(Red, [single]), shack: hut },
      pile(Green, [green]),
    ];
    repossess(g);
    g.rules.giveAway(g.state, g.B.id, {
      keepCardId: green.id,
      gifts: { [single.id]: g.C.id },
    });
    expect(g.C.properties).toMatchObject([{ color: Red, shack: hut }]);
  });

  test("a single property that is kept keeps its Shack", () => {
    const g = noMercy(2);
    const hut = shack();
    const single = property(Red);
    const green = property(Green);
    g.B.properties = [
      { ...pile(Red, [single]), shack: hut },
      pile(Green, [green]),
    ];
    repossess(g);
    g.rules.giveAway(g.state, g.B.id, {
      keepCardId: single.id,
      gifts: { [green.id]: g.A.id },
    });
    expect(g.B.properties).toMatchObject([{ color: Red, shack: hut }]);
  });

  test("a gift can win the game for somebody else", () => {
    const g = noMercy(3);
    const [one, two] = [property(Utility), property(Green)];
    g.B.properties = [pile(Utility, [one]), pile(Green, [two])];
    g.C.properties = [
      fullSet(Red),
      fullSet(Brown),
      pile(Utility, [property(Utility)]),
    ];
    repossess(g);
    g.rules.giveAway(g.state, g.B.id, {
      keepCardId: two.id,
      gifts: { [one.id]: g.C.id },
    });
    expect(g.state.winner).toBe(g.C.id);
  });

  test("Tax Collector does the same with the bank", () => {
    const g = noMercy(3);
    const [ten, five, one] = [money(10), money(5), money(1)];
    g.B.bank = [ten, five, one];
    g.play(card(CardType.TaxCollector, 5), {
      action: "taxCollector",
      targetPlayerId: g.B.id,
    });
    g.rules.giveAway(g.state, g.B.id, {
      keepCardId: ten.id,
      gifts: { [five.id]: g.C.id, [one.id]: g.A.id },
    });
    expect([g.A, g.B, g.C].map(bankTotal)).toEqual([1, 10, 5]);
  });

  test("nobody is asked to give away a single card", () => {
    const g = noMercy(3);
    g.B.bank = [money(5)];
    g.B.properties = [pile(Red, [property(Red)])];
    expect(() => repossess(g)).toThrow("nothing to give");
    expect(() =>
      g.play(card(CardType.TaxCollector, 5), {
        action: "taxCollector",
        targetPlayerId: g.B.id,
      }),
    ).toThrow("nothing to give");
  });

  test("a countered no brings the choice back, not an error", () => {
    const g = noMercy(3);
    const cards = [property(Red), property(Green, 4), property(Pink)];
    g.B.properties = cards.map((c) => pile(c.colors![0]!, [c]));
    g.A.hand.push(jsn());
    g.B.hand.push(jsn());
    repossess(g);
    g.engine.respondJustSayNo(g.state, g.B.id);
    g.engine.respondJustSayNo(g.state, g.A.id);
    expect(g.state.turn!.pendingAction!.justSayNoChains).toEqual([]);
    // Left to the clock: the best one stays, the rest goes round the table.
    g.engine.settleFor(g.state, g.B.id);
    expect(table(g.B)).toEqual([cards[1]!]);
    expect(table(g.C)).toEqual([cards[0]!]);
    expect(table(g.A)).toEqual([cards[2]!]);
  });
});

describe("No Mercy: Just Say No", () => {
  test("stops Forced Debt, and only for the one who says it", () => {
    const g = noMercy(3);
    g.B.hand = [jsn()];
    g.play(card(CardType.ForcedDebt, 2), {
      action: "forcedDebt",
      targetPlayerId: g.B.id,
    });
    g.engine.respondJustSayNo(g.state, g.B.id);
    g.engine.respondAcceptAction(g.state, g.A.id);
    expect(g.B.debtChips).toEqual([null, null, null]);

    g.B.hand = [jsn()];
    g.B.bank = [money(1)];
    g.C.bank = [money(1)];
    g.play(card(CardType.Heist, 4), {
      action: "heist",
      picks: { [g.B.id]: g.B.bank[0]!.id, [g.C.id]: g.C.bank[0]!.id },
    });
    g.engine.respondJustSayNo(g.state, g.B.id);
    g.engine.respondAcceptAction(g.state, g.C.id);
    g.engine.respondAcceptAction(g.state, g.A.id);
    expect([g.A, g.B, g.C].map(bankTotal)).toEqual([1, 1, 0]);
  });

  test("costs a play in your own turn and nothing in another's", () => {
    const g = noMercy(2);
    g.A.hand.push(jsn());
    g.B.hand = [jsn(), jsn()];
    g.play(card(CardType.ForcedDebt, 2), {
      action: "forcedDebt",
      targetPlayerId: g.B.id,
    });
    expect(g.state.turn!.cardsPlayed).toBe(1);
    g.engine.respondJustSayNo(g.state, g.B.id);
    expect(g.state.turn!.cardsPlayed).toBe(1);
    g.engine.respondJustSayNo(g.state, g.A.id);
    expect(g.state.turn!.cardsPlayed).toBe(2);
    g.engine.respondJustSayNo(g.state, g.B.id);
    g.engine.respondAcceptAction(g.state, g.A.id);
    expect(g.B.debtChips).toEqual([null, null, null]);
  });

  test("with no plays left a no stands at once", () => {
    const g = noMercy(3);
    g.state.turn!.cardsPlayed = 2;
    g.A.hand.push(jsn());
    g.B.hand = [jsn()];
    g.play(card(CardType.ForcedDebt, 2), {
      action: "forcedDebt",
      targetPlayerId: g.B.id,
    });
    g.engine.respondJustSayNo(g.state, g.B.id);
    expect(g.state.turn!.pendingAction).toBeNull();
    expect(g.A.hand.some((c) => c.type === CardType.JustSayNo)).toBe(true);
  });

  test("the last play spent on one no leaves none for the next", () => {
    const g = noMercy(3);
    g.state.turn!.cardsPlayed = 1;
    g.A.hand.push(jsn(), jsn());
    g.A.properties = [fullSet(Red)];
    g.B.hand = [jsn()];
    g.C.hand = [jsn()];
    g.play(make.rentAny(), { action: "rent", color: Red });
    g.engine.respondJustSayNo(g.state, g.B.id);
    g.engine.respondJustSayNo(g.state, g.C.id);
    g.engine.respondJustSayNo(g.state, g.A.id);
    // B pays after all; C's no can no longer be answered.
    expect(g.state.turn!.pendingAction!.respondedPlayerIds).toEqual([g.C.id]);
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.B.debtChips![0]).toBe(g.A.id);
    expect(g.C.debtChips![0]).toBeNull();
  });
});

describe("No Mercy: repaying a debt", () => {
  /** B's turn, with chips out to these players. */
  function indebted(count: number, ...holders: string[]) {
    const g = noMercy(count);
    owe(g.B, ...holders.map((h) => g[h as "A" | "C" | "D"]));
    g.turnOf(g.B);
    g.B.hand = [money(1), money(2)];
    const repay = (to: Player, c: Card) => {
      if (!g.B.hand.includes(c)) g.B.hand.push(c);
      g.rules.repayDebt(g.state, g.B.id, to.id, c.id);
      return c;
    };
    return { ...g, repay };
  }

  test("comes before any other play and before ending the turn", () => {
    const g = indebted(2, "A");
    const c = g.B.hand[0]!;
    const refused = "Repay your debts first";
    expect(() => g.engine.playCardToBank(g.state, g.B.id, c.id)).toThrow(refused);
    expect(() => g.engine.endTurn(g.state, g.B.id)).toThrow(refused);
    g.repay(g.A, c);
    expect(g.B.debtChips).toEqual([null, null, null]);
    expect(g.A.bank).toEqual([c]);
    expect(g.state.turn!.cardsPlayed).toBe(1);
    g.engine.playCardToBank(g.state, g.B.id, g.B.hand[0]!.id);
  });

  test("the debtor picks the order, and each one is a play", () => {
    const g = indebted(3, "A", "C", "A");
    g.repay(g.C, money(1));
    g.repay(g.A, money(1));
    expect(() => g.repay(g.C, money(1))).toThrow("owe that player nothing");
    g.B.hand.pop();
    g.repay(g.A, money(1));
    expect(g.state.turn!.cardsPlayed).toBe(3);
    g.engine.endTurn(g.state, g.B.id);
  });

  test("without cards the remaining chips stay out", () => {
    const g = indebted(2, "A", "A");
    g.B.hand = [];
    g.repay(g.A, money(1));
    expect(g.B.debtChips!.filter(Boolean)).toHaveLength(1);
    g.engine.endTurn(g.state, g.B.id);
    expect(g.state.turn!.playerId).toBe(g.A.id);
  });

  test("a property goes to the holder's table and can win", () => {
    const g = indebted(2, "A");
    g.A.properties = [
      fullSet(Red),
      fullSet(Brown),
      pile(Utility, [property(Utility)]),
    ];
    g.repay(g.A, property(Utility));
    expect(g.state.winner).toBe(g.A.id);
  });

  test("a wild is for the holder to place before the turn goes on", () => {
    const g = indebted(2, "A");
    const w = g.repay(g.A, wild(Red, Yellow));
    expect(() =>
      g.engine.playCardToBank(g.state, g.B.id, g.B.hand[0]!.id),
    ).toThrow();
    g.engine.assignReceivedWildcard(g.state, g.A.id, w.id, Red);
    g.engine.playCardToBank(g.state, g.B.id, g.B.hand[0]!.id);
  });

  test("Go Again and Just Say No can only be banked", () => {
    const g = indebted(2, "A", "A");
    const cards = [card(CardType.GoAgain, 1), jsn()];
    for (const c of cards) g.repay(g.A, c);
    expect(g.A.bank).toEqual(cards);
    expect(g.state.turn!.receivedCard ?? null).toBeNull();
  });

  test("an action card can be banked or played, and is in no hand", () => {
    const g = indebted(2, "A");
    const c = g.repay(g.A, card(CardType.Yoink, 2));
    expect(g.state.turn!.receivedCard).toMatchObject({ playerId: g.A.id, card: c });
    expect(g.A.hand).not.toContain(c);
    expect(() => g.rules.useReceivedCard(g.state, g.B.id)).toThrow();
    g.rules.useReceivedCard(g.state, g.A.id);
    expect(g.A.bank).toEqual([c]);
    expect(g.state.turn).toMatchObject({ playerId: g.B.id, phase: "play" });
  });

  test("a card that could do nothing is banked without asking", () => {
    const g = indebted(2, "A");
    const c = g.repay(g.A, card(CardType.Heist, 4));
    expect(g.A.bank).toEqual([c]);
  });

  test("a repaid Shack may be built, as in the holder's own turn", () => {
    const g = indebted(2, "A");
    g.A.properties = [pile(Red, [property(Red)])];
    const c = g.repay(g.A, shack());
    g.rules.useReceivedCard(g.state, g.A.id, {
      action: "shack",
      cardId: c.id,
      setColor: Red,
    });
    expect(g.A.properties[0]!.shack).toBe(c);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("a repaid Pass Go, Go, Go! fills the holder's hand", () => {
    const g = indebted(2, "A");
    const c = g.repay(g.A, card(CardType.PassGoGoGo, 1));
    g.rules.useReceivedCard(g.state, g.A.id, {
      action: "passGoGoGo",
      cardId: c.id,
    });
    expect(g.A.hand).toHaveLength(7);
    expect(g.state.turn!.cardsPlayed).toBe(1);
  });

  test("repaid rent charges everybody, then the debtor plays on", () => {
    const g = indebted(4, "A", "C");
    g.A.properties = [fullSet(Red)];
    g.B.hand = [money(1), jsn()];
    g.C.hand = [jsn()];
    g.A.hand = [jsn()];
    g.D.bank = [money(10)];
    const before = countCards(g.state);

    const rent = make.rent(Red, Yellow);
    g.repay(g.A, rent);
    g.rules.useReceivedCard(g.state, g.A.id, {
      action: "rent",
      cardId: rent.id,
      color: Red,
    });
    expect(g.state.turn!.pendingAction).toMatchObject({
      sourcePlayerId: g.A.id,
      targetPlayerIds: [g.B.id, g.C.id, g.D.id],
      amount: 6,
    });
    expect(g.state.turn).toMatchObject({ playerId: g.B.id, cardsPlayed: 1 });

    // It is B's turn, so B's no is a play; the others' are not.
    g.engine.respondJustSayNo(g.state, g.B.id);
    expect(g.state.turn!.cardsPlayed).toBe(2);
    g.engine.respondJustSayNo(g.state, g.C.id);
    g.engine.respondJustSayNo(g.state, g.A.id);
    expect(g.state.turn!.cardsPlayed).toBe(2);
    g.engine.respondAcceptAction(g.state, g.A.id);
    g.engine.settleFor(g.state, g.D.id);
    // A countered one of the two. The other owes after all.
    for (const p of [g.B, g.C]) g.engine.settleFor(g.state, p.id);
    expect(bankTotal(g.A)).toBe(10);
    expect(g.state.turn).toMatchObject({ playerId: g.B.id, phase: "play" });

    // The second debt is next, and it takes the last play.
    expect(g.rules.debtsDue(g.state)).toHaveLength(1);
    g.repay(g.C, g.B.hand[0]!);
    expect(g.state.turn!.cardsPlayed).toBe(3);
    expect(countCards(g.state)).toBe(before + 1);
    g.engine.endTurn(g.state, g.B.id);
  });

  test("a chip lost to a repaid card is due next turn, not now", () => {
    const g = indebted(2, "A");
    const c = g.repay(g.A, card(CardType.Yoink, 2));
    g.rules.useReceivedCard(g.state, g.A.id, {
      action: "yoink",
      cardId: c.id,
      targetPlayerId: g.B.id,
    });
    g.engine.respondAcceptAction(g.state, g.B.id);
    expect(g.B.debtChips![0]).toBe(g.A.id);
    expect(g.rules.debtsDue(g.state)).toEqual([]);
    g.engine.endTurn(g.state, g.B.id);
    g.engine.endTurn(g.state, g.A.id);
    expect(g.rules.debtsDue(g.state)).toHaveLength(1);
  });

  test("a wrong use changes nothing and can be tried again", () => {
    const g = indebted(2, "A");
    const c = g.repay(g.A, card(CardType.Yoink, 2));
    const use = (play: any) => () =>
      g.rules.useReceivedCard(g.state, g.A.id, play);
    expect(
      use({ action: "yoink", cardId: g.A.hand[0]!.id, targetPlayerId: g.B.id }),
    ).toThrow();
    expect(
      use({ action: "yoink", cardId: c.id, targetPlayerId: g.A.id }),
    ).toThrow();
    expect(use({ action: "goAgain", cardId: c.id })).toThrow();
    expect(g.state.turn!.receivedCard!.card).toBe(c);
  });
});

describe("No Mercy: leaving, dropping out and the clock", () => {
  function waiting(count = 3, settings: Partial<GameSettings> = {}) {
    const g = noMercy(count, settings);
    owe(g.B, g.A);
    g.turnOf(g.B);
    const yoink = card(CardType.Yoink, 2);
    g.B.hand = [money(1), yoink];
    const total = countCards(g.state);
    const repay = (c = yoink) =>
      g.rules.repayDebt(g.state, g.B.id, g.A.id, c.id);
    return { ...g, yoink, repay, total };
  }

  const holding = (state: GameState) =>
    countCards(state) + (state.turn?.receivedCard ? 1 : 0);

  test("a holder who leaves gives the chips back", () => {
    const g = waiting();
    owe(g.C, g.B, g.A);
    g.engine.removePlayer(g.state, g.A.id);
    expect(g.B.debtChips).toEqual([null, null, null]);
    expect(g.C.debtChips).toEqual([g.B.id, null, null]);
    g.engine.playCardToBank(g.state, g.B.id, g.B.hand[0]!.id);
  });

  test("a holder who leaves with a repaid card lets the turn go on", () => {
    const g = waiting();
    g.repay();
    expect(holding(g.state)).toBe(g.total);
    g.engine.removePlayer(g.state, g.A.id);
    expect(g.state.turn).toMatchObject({ playerId: g.B.id, phase: "play" });
    expect(holding(g.state)).toBe(g.total);
  });

  test("so does a holder who leaves in the middle of using it", () => {
    for (const leave of ["removePlayer", "resignPlayer"] as const) {
      const g = waiting();
      g.repay();
      g.rules.useReceivedCard(g.state, g.A.id, {
        action: "yoink",
        cardId: g.yoink.id,
        targetPlayerId: g.C.id,
      });
      g.engine[leave](g.state, g.A.id);
      expect(g.state.turn).toMatchObject({
        playerId: g.B.id,
        phase: "play",
        pendingAction: null,
      });
      expect(holding(g.state)).toBe(g.total);
    }
  });

  test("a debtor who leaves hands the turn on, and no card is lost", () => {
    for (const used of [false, true]) {
      const g = waiting();
      g.repay();
      if (used) {
        g.rules.useReceivedCard(g.state, g.A.id, {
          action: "yoink",
          cardId: g.yoink.id,
          targetPlayerId: g.C.id,
        });
      }
      g.engine.removePlayer(g.state, g.B.id);
      expect(g.state.turn).toMatchObject({ playerId: g.C.id, phase: "play" });
      expect(holding(g.state)).toBe(g.total);
    }
  });

  test("the last one standing wins, repaid card and all", () => {
    const g = waiting(2);
    g.repay();
    g.engine.removePlayer(g.state, g.B.id);
    expect(g.state.winner).toBe(g.A.id);
    expect(holding(g.state)).toBe(g.total);
  });

  test("leaving after Go Again does not keep the turn", () => {
    const g = noMercy(3);
    g.A.hand = Array.from({ length: 9 }, () => money(1));
    g.play(card(CardType.GoAgain, 1), { action: "goAgain" });
    g.engine.removePlayer(g.state, g.A.id);
    expect(g.state.turn!.playerId).toBe(g.B.id);
  });

  test("a card for somebody who is away goes to their bank", () => {
    const g = waiting();
    g.A.connected = false;
    g.repay();
    expect(g.A.bank).toEqual([g.yoink]);
    expect(g.state.turn!.phase).toBe(TurnPhase.Play);
  });

  test("out of time, a repaid card is banked", () => {
    const g = waiting(3, { turnTimer: 30 });
    g.repay();
    expect(g.state.turn!.expiresAt).toBeNull();
    g.engine.handleTurnTimeout(g.state);
    expect(g.state.turn!.receivedCard).toBeTruthy();
    g.state.turn!.receivedCard!.expiresAt = Date.now() - 1;
    g.engine.handleTurnTimeout(g.state);
    expect(g.A.bank).toEqual([g.yoink]);
    // The debtor gets the rest of their own time back.
    expect(g.state.turn!.expiresAt).toBeGreaterThan(Date.now() + 25_000);
  });

  test("out of time, the cheapest card repays and the turn ends", () => {
    const g = waiting(3, { turnTimer: 30 });
    const note = g.B.hand[0]!;
    g.state.turn!.expiresAt = Date.now() - 1;
    g.engine.handleTurnTimeout(g.state);
    expect(g.A.bank).toEqual([note]);
    expect(g.B.debtChips![0]).toBeNull();
    g.engine.handleTurnTimeout(g.state);
    expect(g.state.turn!.playerId).toBe(g.C.id);
  });

  test("the clock runs everything down without anybody at the keys", () => {
    const g = noMercy(3, { turnTimer: 1 });
    owe(g.A, g.B, g.C, g.B);
    const now = Date.now;
    let clock = now();
    Date.now = () => clock;
    try {
      const seen = new Set<string>();
      for (let i = 0; i < 400 && g.state.phase === GamePhase.Playing; i++) {
        clock += 1100;
        g.engine.updateTurnForPresence(g.state);
        g.engine.handleTurnTimeout(g.state);
        if (g.state.turn) seen.add(g.state.turn.playerId);
      }
      expect(seen.size).toBe(3);
      expect(g.A.debtChips).toEqual([null, null, null]);
    } finally {
      Date.now = now;
    }
  });

  test("a bot that hangs with a repaid card gets it banked", () => {
    const g = waiting();
    g.A.isBot = true;
    g.repay();
    g.state.lastActivityAt = Date.now() - 31_000;
    g.engine.handleTurnTimeout(g.state);
    expect(g.A.bank).toEqual([g.yoink]);
  });

  test("an empty room keeps a repaid card waiting", () => {
    const g = waiting(3, { turnTimer: 30 });
    g.repay();
    for (const p of g.players) p.connected = false;
    g.state.turn!.receivedCard!.expiresAt = Date.now() - 1;
    g.engine.updateTurnForPresence(g.state);
    g.engine.handleTurnTimeout(g.state);
    expect(g.state.turn!.receivedCard!.expiresAt).toBeNull();
    for (const p of g.players) p.connected = true;
    g.engine.updateTurnForPresence(g.state);
    g.engine.handleTurnTimeout(g.state);
    expect(g.state.turn!.receivedCard!.expiresAt).toBeGreaterThan(Date.now());
    // The turn's own clock stays stopped for it.
    expect(g.state.turn!.expiresAt).toBeNull();
  });
});
