import { afterAll, afterEach, describe, expect, it } from "bun:test";
import { CardType, GamePhase } from "../models/types.ts";
import { closeTables, table } from "./test-helpers.ts";

afterAll(closeTables);
afterEach(() => {
  delete process.env.COOPOLY_DEV_TOOLS;
});

function hostAndGuest() {
  const t = table();
  return { ...t, host: t.join("Host"), guest: t.join("Guest") };
}

describe("room controls", () => {
  it("belong to the host alone", () => {
    const { game, guest } = hostAndGuest();
    for (const type of ["START_GAME", "ADD_BOT", "REMATCH", "RETURN_TO_LOBBY"]) {
      guest.say(type);
      expect(guest.errors()).toEqual(["Only the host can do that"]);
    }
    guest.say("UPDATE_SETTINGS", { settings: { setsToWin: 1 } });
    guest.say("SET_ROOM_VISIBILITY", { isPublic: true });
    expect(guest.errors()).toHaveLength(2);
    expect(game.phase).toBe(GamePhase.Waiting);
    expect(game.settings.setsToWin).toBe(3);
    expect(game.isPublic).toBe(false);
  });

  it("keep only plausible settings", () => {
    const { game, host } = hostAndGuest();
    host.say("UPDATE_SETTINGS", {
      settings: { setsToWin: 0, movesPerTurn: 9999, maxHandSize: "x", junk: 1 },
    });
    expect(game.settings).toMatchObject({
      setsToWin: 1,
      movesPerTurn: 5,
      maxHandSize: 7,
    });
    expect(game.settings).not.toHaveProperty("junk");
  });

  it("cannot restart or abandon a game that is still on", () => {
    const { game, host } = hostAndGuest();
    host.say("START_GAME");
    const turn = game.turn;
    host.say("REMATCH");
    host.say("RETURN_TO_LOBBY");
    expect(host.errors()).toHaveLength(2);
    expect(game.phase).toBe(GamePhase.Playing);
    expect(game.turn).toBe(turn);
  });

  it("deal a player who resigned but stayed into the rematch", () => {
    const { game, host, guest } = hostAndGuest();
    host.say("START_GAME");
    guest.say("RESIGN");
    expect(game.phase).toBe(GamePhase.Finished);
    host.say("REMATCH");
    expect(host.errors()).toEqual([]);
    expect(game.phase).toBe(GamePhase.Playing);
    expect(game.players.every((p) => p.connected)).toBe(true);
  });
});

describe("refreshing the page", () => {
  it("keeps the host their seat and their room, bots or not", () => {
    const { game, host, join } = hostAndGuest();
    host.say("ADD_BOT");
    const { id, token } = host;
    host.close();
    expect(game.players).toHaveLength(3);
    const back = join("Host", { reconnectToken: token });
    expect(back.id).toBe(id);
    expect(game.players.map((p) => p.name).slice(0, 2)).toEqual([
      "Host",
      "Guest",
    ]);
    expect(back.state().players.find((p) => p.isHost)!.id).toBe(id);
    back.say("ADD_BOT");
    expect(back.errors()).toEqual([]);
  });

  it("keeps a player's hand mid-game", () => {
    const { host, guest, join } = hostAndGuest();
    host.say("START_GAME");
    const hand = guest.state().players[1]!.hand;
    guest.close();
    const back = join("Guest", { reconnectToken: guest.token });
    expect(back.state().players[1]!.hand).toEqual(hand);
  });

  it("does not let anyone else in with the id they can see", () => {
    const { host, guest, join } = hostAndGuest();
    host.say("START_GAME");
    const thief = join("Host", { playerId: host.id });
    expect(thief.errors()).toEqual(["Game already started"]);
    expect(thief.id).toBeUndefined();
    expect(JSON.stringify(guest.received)).not.toContain(host.token);
  });
});

describe("developer messages", () => {
  const cheat = { cardType: CardType.DealBreaker };

  it("are refused unless the server opts in", () => {
    const { game, host } = hostAndGuest();
    host.say("START_GAME");
    const targetPlayerId = host.id;
    host.say("DEV_INJECT_CARD", { ...cheat, targetPlayerId });
    host.say("DEV_GIVE_COMPLETE_SET", { color: "brown", targetPlayerId });
    host.say("DEV_SET_MONEY", { amount: 10, targetPlayerId });
    expect(host.errors()).toHaveLength(3);
    expect(game.players[0]!.hand).toHaveLength(7);
    expect(game.players[0]!.bank).toHaveLength(0);
    expect(game.players[0]!.properties).toHaveLength(0);

    process.env.COOPOLY_DEV_TOOLS = "true";
    host.say("DEV_INJECT_CARD", { ...cheat, targetPlayerId });
    expect(host.errors()).toEqual([]);
    expect(game.players[0]!.hand).toHaveLength(8);
  });
});
