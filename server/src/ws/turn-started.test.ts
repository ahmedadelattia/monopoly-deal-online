import { afterAll, expect, it } from "bun:test";
import { money } from "../engine/test-helpers.ts";
import { closeTables, table, until, type Client } from "./test-helpers.ts";

afterAll(closeTables);

const turnsOf = (client: Client) =>
  client.received
    .filter((m) => m.type === "TURN_STARTED")
    .map((m) => m.payload.playerId);

it("announces the turn a bot hands back", async () => {
  const { game, join } = table({ turnTimer: 0, botSpeed: "instant" });
  const human = join("Human");
  human.say("ADD_BOT");
  human.say("START_GAME");
  for (const p of game.players) p.hand = [money(1)];
  game.deck = Array.from({ length: 60 }, () => money(1));
  const [me, bot] = game.players.map((p) => p.id);
  human.say("END_TURN");
  await until(() => turnsOf(human).length === 3);
  expect(turnsOf(human)).toEqual([me, bot, me]);
});

it("announces a turn that started because time ran out", async () => {
  const { game, join } = table({ turnTimer: 30 });
  const a = join("A");
  const b = join("B");
  a.say("START_GAME");
  game.turn!.expiresAt = Date.now() - 1;
  await until(() => turnsOf(b).length === 2);
  expect(turnsOf(b)).toEqual([a.id, b.id]);
});
