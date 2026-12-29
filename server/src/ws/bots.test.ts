import { afterAll, describe, expect, it } from "bun:test";
import { CardType, PropertyColor as C } from "../models/types.ts";
import {
  bankTotal,
  card,
  fullSet,
  jsn,
  money,
} from "../engine/test-helpers.ts";
import { closeTables, table, until } from "./test-helpers.ts";

afterAll(closeTables);

/** A human who has just handed the turn to the first of two bots. */
function humanAndTwoBots() {
  const t = table({ turnTimer: 0, botSpeed: "instant" });
  const human = t.join("Human");
  human.say("ADD_BOT");
  human.say("ADD_BOT");
  human.say("START_GAME");
  const [h, a, b] = t.game.players;
  for (const p of [h!, a!, b!]) p.hand = [money(1), money(1)];
  // Only money to draw, so nobody has any ideas of their own.
  t.game.deck = Array.from({ length: 60 }, () => money(1));
  return { ...t, human, h: h!, a: a!, b: b! };
}

describe("bots answering each other", () => {
  it("carries on when a human says no before another bot has paid", async () => {
    const { game, human, h, a, b } = humanAndTwoBots();
    h.hand.push(jsn());
    h.bank = [money(10)];
    b.bank = [money(10)];
    a.hand = [card(CardType.Birthday, 2)];
    human.say("END_TURN");
    await until(() => !!game.turn?.pendingAction);
    const demand = game.turn!.pendingAction;
    human.say("JUST_SAY_NO");
    await until(() => game.turn?.pendingAction !== demand);
    expect(bankTotal(h)).toBe(10);
    expect(b.bank.some((c) => c.value === 10)).toBe(false);
  });

  it("answers a no said by another bot", async () => {
    const { game, human, a, b } = humanAndTwoBots();
    b.properties = [fullSet(C.Brown)];
    b.hand = [jsn()];
    a.hand = [card(CardType.DealBreaker, 5)];
    human.say("END_TURN");
    // Round to the human again means nothing got stuck on the way.
    await until(() => game.turn?.playerId === game.players[0]!.id);
    expect(b.properties).toHaveLength(1);
  });

  it("end their own turns after their last play", async () => {
    const { game, human, h, a } = humanAndTwoBots();
    game.settings.movesPerTurn = 1;
    human.say("END_TURN");
    await until(() => game.turn?.playerId === h.id);
    expect(a.bank).toHaveLength(1);
  });

  it("end it when that play had to be answered first", async () => {
    const { game, human, h, a, b } = humanAndTwoBots();
    game.settings.movesPerTurn = 1;
    h.bank = [money(2)];
    b.bank = [money(2)];
    a.hand = [card(CardType.Birthday, 2)];
    human.say("END_TURN");
    await until(() => !!game.turn?.pendingAction);
    human.say("PAY_WITH_CARDS", { cardIds: [h.bank[0]!.id] });
    await until(() => game.turn?.playerId === h.id);
    expect(bankTotal(a)).toBeGreaterThanOrEqual(4);
  });
});

describe("a human's last play", () => {
  it("leaves the turn with them, for everyone to see, until END_TURN", async () => {
    const { game, human, h, a } = humanAndTwoBots();
    game.settings.movesPerTurn = 1;
    human.say("PLAY_CARD_TO_BANK", { cardId: h.hand[0]!.id });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(human.errors()).toEqual([]);
    expect(human.state().turn!.playerId).toBe(h.id);
    human.say("PLAY_CARD_TO_BANK", { cardId: h.hand[0]!.id });
    expect(human.errors()).toEqual(["Already played maximum cards this turn"]);
    human.say("END_TURN");
    expect([a.id, game.players[2]!.id, h.id]).toContain(game.turn!.playerId);
    await until(() => game.turn?.playerId === h.id && game.turn.cardsPlayed === 0);
  });
});
