import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { CardType, PropertyColor as C, toClientState } from "../models/types.ts";
import type { GameEngine } from "./game-engine.ts";
import type { GameState, Player } from "../models/types.ts";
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

const later = (seconds: number) =>
  setSystemTime(new Date(Date.now() + seconds * 1000));

/** The first player charges 8M dark blue rent to everybody. */
function chargeRent(engine: GameEngine, state: GameState, source: Player) {
  source.properties = [fullSet(C.DarkBlue)];
  const rent = card(CardType.RentDual, 1, [C.DarkBlue, C.Green]);
  source.hand.push(rent);
  engine.playActionCard(state, source.id, {
    action: "rentDual",
    cardId: rent.id,
    color: C.DarkBlue,
  });
}

function collectDebt(
  engine: GameEngine,
  state: GameState,
  source: Player,
  target: Player,
) {
  const debt = card(CardType.DebtCollector, 3);
  source.hand.push(debt);
  engine.playActionCard(state, source.id, {
    action: "debtCollector",
    cardId: debt.id,
    targetPlayerId: target.id,
  });
}

describe("Just Say No with several targets", () => {
  function twoNos() {
    const g = game(3);
    const [a, b, c] = g.players as [Player, Player, Player];
    for (const p of [b, c]) {
      p.hand = [jsn(), money(1)];
      p.bank = [money(10)];
    }
    chargeRent(g.engine, g.state, a);
    g.engine.respondJustSayNo(g.state, b.id);
    g.engine.respondJustSayNo(g.state, c.id);
    return { ...g, a, b, c };
  }

  it("keeps one exchange per target, so both nos stand", () => {
    const { engine, state, a, b, c } = twoNos();
    expect(
      state.turn!.pendingAction!.justSayNoChains!.map((x) => x.initiatorTargetId),
    ).toEqual([b.id, c.id]);

    engine.respondAcceptAction(state, a.id);
    engine.respondAcceptAction(state, a.id);

    expect(state.turn!.pendingAction).toBeNull();
    expect([bankTotal(a), bankTotal(b), bankTotal(c)]).toEqual([0, 10, 10]);
  });

  it("countering one no leaves the other standing", () => {
    const { engine, state, a, b, c } = twoNos();
    a.hand.push(jsn());
    engine.respondJustSayNo(state, a.id); // answers B, who said no first
    engine.respondAcceptAction(state, a.id); // lets C's stand
    engine.respondPayWithCards(state, b.id, [b.bank[0]!.id]);

    expect(state.turn!.pendingAction).toBeNull();
    expect([bankTotal(a), bankTotal(b), bankTotal(c)]).toEqual([10, 0, 10]);
  });

  it("does not hold up the other targets' payments", () => {
    const { engine, state, players } = game(3);
    const [a, b, c] = players as [Player, Player, Player];
    b.hand.push(jsn());
    c.bank = [money(10)];
    chargeRent(engine, state, a);
    engine.respondJustSayNo(state, b.id);
    // C's own view offers the payment, not B's exchange.
    expect(
      toClientState(state, c.id).turn!.pendingAction!.justSayNoChain,
    ).toBeUndefined();
    expect(
      toClientState(state, a.id).turn!.pendingAction!.justSayNoChain!
        .initiatorTargetId,
    ).toBe(b.id);
    engine.respondPayWithCards(state, c.id, [c.bank[0]!.id]);
    expect(bankTotal(a)).toBe(10);
  });

  it("does not let somebody who said no pay at the same time", () => {
    const { engine, state, b } = twoNos();
    expect(() =>
      engine.respondPayWithCards(state, b.id, [b.bank[0]!.id]),
    ).toThrow("Just Say No");
  });
});

describe("accepting a demand for money", () => {
  it("is refused while the payer has something to pay with", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.bank = [money(10)];
    chargeRent(engine, state, a);
    expect(() => engine.respondAcceptAction(state, b.id)).toThrow("must pay");
    expect(state.turn!.pendingAction).not.toBeNull();
    expect(bankTotal(b)).toBe(10);
  });

  it("closes the debt when there is nothing payable on the table", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.properties = [pile(C.Red, [rainbow()])];
    chargeRent(engine, state, a);
    engine.respondAcceptAction(state, b.id);
    expect(state.turn!.pendingAction).toBeNull();
  });

  it("still works for the source after a Just Say No", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.bank = [money(10)];
    b.hand.push(jsn());
    chargeRent(engine, state, a);
    engine.respondJustSayNo(state, b.id);
    engine.respondAcceptAction(state, a.id);
    expect(state.turn!.pendingAction).toBeNull();
    expect(bankTotal(b)).toBe(10);
  });
});

describe("who may answer", () => {
  function slyDeal() {
    const g = game(3);
    const [a, b, c] = g.players as [Player, Player, Player];
    const red = property(C.Red);
    b.properties = [pile(C.Red, [red])];
    c.hand.push(jsn());
    a.hand.push(jsn());
    const sly = card(CardType.SlyDeal, 3);
    a.hand.push(sly);
    g.engine.playActionCard(g.state, a.id, {
      action: "slyDeal",
      cardId: sly.id,
      targetPlayerId: b.id,
      targetCardId: red.id,
    });
    return { ...g, a, b, c };
  }

  it("ignores a bystander", () => {
    const { engine, state, c } = slyDeal();
    expect(() => engine.respondJustSayNo(state, c.id)).toThrow();
    expect(() => engine.respondAcceptAction(state, c.id)).toThrow();
    expect(c.hand).toHaveLength(2); // the card was not spent
  });

  it("does not let the player who played it answer it", () => {
    const { engine, state, a } = slyDeal();
    expect(() => engine.respondAcceptAction(state, a.id)).toThrow();
    expect(() => engine.respondJustSayNo(state, a.id)).toThrow();
    expect(a.properties).toHaveLength(0);
    expect(state.turn!.pendingAction).not.toBeNull();
  });
});

describe("paying", () => {
  it("rejects a card listed twice without moving anything", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    const three = money(3);
    b.bank = [three, money(4)];
    collectDebt(engine, state, a, b);
    const before = countCards(state);
    expect(() =>
      engine.respondPayWithCards(state, b.id, [three.id, three.id]),
    ).toThrow("twice");
    expect(countCards(state)).toBe(before);
    expect(bankTotal(b)).toBe(7);
  });

  it("automatic payment reaches houses and hotels", () => {
    const { engine, state, players } = game(3);
    const [a, b] = players as [Player, Player];
    b.properties = [
      { ...pile(C.Brown, [property(C.Brown, 1), property(C.Brown, 1)]),
        house: card(CardType.House, 3) },
    ];
    b.connected = false;
    collectDebt(engine, state, a, b);
    // 5M owed and exactly 5M on the table.
    expect(b.properties).toHaveLength(0);
    expect(b.bank).toHaveLength(0);
    expect(bankTotal(a)).toBe(3);
    expect(a.properties[0]!.cards).toHaveLength(2);
  });

  it("does not wait for an answer when there is nobody to ask", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.connected = false;
    const birthday = card(CardType.Birthday, 2);
    a.hand.push(birthday);
    engine.playActionCard(state, a.id, {
      action: "birthday",
      cardId: birthday.id,
    });
    expect(state.turn!.pendingAction).toBeNull();
    expect(state.turn!.phase as string).toBe("play");
  });
});

describe("bot watchdog", () => {
  it("leaves a human alone however long they think", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    a.isBot = true;
    b.bank = [money(10)];
    chargeRent(engine, state, a);
    later(3600);
    expect(engine.handleTurnTimeout(state)).toBe(false);
    expect(state.turn!.pendingAction).not.toBeNull();
  });

  it("pays in full for a stuck bot", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    b.isBot = true;
    b.bank = [money(5), money(5)];
    chargeRent(engine, state, a);
    later(31);
    expect(engine.handleTurnTimeout(state)).toBe(true);
    expect(state.turn!.pendingAction).toBeNull();
    expect([bankTotal(a), bankTotal(b)]).toEqual([10, 0]);
  });

  it("ends a stuck bot's own turn within the hand limit", () => {
    const { engine, state, players } = game(2);
    const [a, b] = players as [Player, Player];
    a.isBot = true;
    a.hand = Array.from({ length: 9 }, () => money(1));
    later(31);
    engine.handleTurnTimeout(state);
    expect(state.turn!.playerId).toBe(b.id);
    expect(a.hand).toHaveLength(7);
  });
});

describe("response deadlines", () => {
  it("pays for an idle target once their time is up", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    const [a, b] = players as [Player, Player];
    b.bank = [money(5), money(4)];
    collectDebt(engine, state, a, b);

    const view = toClientState(state, b.id).turn!.pendingAction!;
    expect(view.responseExpiresAt! - Date.now()).toBeGreaterThan(29_000);
    expect(view.responseDeadlines).toBeUndefined();

    later(29);
    engine.handleTurnTimeout(state);
    expect(state.turn!.pendingAction).not.toBeNull();
    later(2);
    expect(engine.handleTurnTimeout(state)).toBe(true);
    expect(state.turn!.pendingAction).toBeNull();
    expect([bankTotal(a), bankTotal(b)]).toEqual([9, 0]);
    // The source gets the rest of their own turn back.
    expect(state.turn!.expiresAt! - Date.now()).toBeGreaterThan(25_000);
  });

  it("gives each answer in an exchange its own time", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    const [a, b] = players as [Player, Player];
    b.hand.push(jsn());
    b.bank = [money(5)];
    collectDebt(engine, state, a, b);
    later(25);
    engine.respondJustSayNo(state, b.id);
    later(25);
    engine.handleTurnTimeout(state);
    expect(state.turn!.pendingAction).not.toBeNull();
    later(6);
    engine.handleTurnTimeout(state);
    // The source ran out of time, so the no stands.
    expect(state.turn!.pendingAction).toBeNull();
    expect(bankTotal(b)).toBe(5);
  });

  it("only answers for the player who is late", () => {
    const { engine, state, players } = game(3, { turnTimer: 30 });
    const [a, b, c] = players as [Player, Player, Player];
    b.hand.push(jsn());
    b.bank = [money(10)];
    c.bank = [money(10)];
    chargeRent(engine, state, a);
    later(20);
    engine.respondJustSayNo(state, b.id);
    later(15);
    engine.handleTurnTimeout(state);
    expect(bankTotal(c)).toBe(0);
    expect(state.turn!.pendingAction!.justSayNoChains).toHaveLength(1);
  });

  it("places a received wildcard for an idle player", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    const [a, b] = players as [Player, Player];
    b.properties = [
      pile(C.Red, [card(CardType.PropertyWildcard, 5, [C.Red, C.Yellow])]),
    ];
    collectDebt(engine, state, a, b);
    engine.respondPayWithCards(state, b.id, [b.properties[0]!.cards[0]!.id]);
    expect(state.turn!.pendingWildcardAssignments).toHaveLength(1);
    later(31);
    engine.updateTurnForPresence(state);
    engine.handleTurnTimeout(state);
    expect(state.turn!.pendingWildcardAssignments).toHaveLength(0);
    expect(a.properties[0]!.color).toBe(C.Red);
    expect(state.turn!.phase as string).toBe("play");
  });

  it("means no limit when the timer is off", () => {
    const { engine, state, players } = game(2, { turnTimer: 0 });
    const [a, b] = players as [Player, Player];
    b.bank = [money(5)];
    collectDebt(engine, state, a, b);
    later(3600);
    engine.updateTurnForPresence(state);
    expect(engine.handleTurnTimeout(state)).toBe(false);
    expect(
      toClientState(state, b.id).turn!.pendingAction!.responseExpiresAt,
    ).toBeNull();
  });

  it("stops while the room is empty and starts fresh afterwards", () => {
    const { engine, state, players } = game(2, { turnTimer: 30 });
    const [a, b] = players as [Player, Player];
    b.bank = [money(5)];
    collectDebt(engine, state, a, b);
    for (const p of players) p.connected = false;
    engine.updateTurnForPresence(state);
    later(300);
    engine.handleTurnTimeout(state);
    b.connected = true;
    engine.updateTurnForPresence(state);
    engine.handleTurnTimeout(state);
    expect(state.turn!.pendingAction).not.toBeNull();
    later(31);
    engine.handleTurnTimeout(state);
    expect(bankTotal(a)).toBe(5);
  });
});
