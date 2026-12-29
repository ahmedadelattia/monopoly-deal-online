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
});
