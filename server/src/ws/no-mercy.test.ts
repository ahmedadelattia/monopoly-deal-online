import { afterEach, describe, expect, test } from "bun:test";
import { closeTables, table, until, type Client } from "./test-helpers.ts";
import { card, fullSet, money, pile, property } from "../engine/test-helpers.ts";
import { RoomManager } from "../rooms/room-manager.ts";
import type { RoomStore, RoomSnapshot } from "../rooms/room-store.ts";
import {
  CardType,
  GamePhase,
  type GameState,
  PropertyColor,
  getOpenResponses,
} from "../models/types.ts";

afterEach(closeTables);

const NO_MERCY = { mode: "noMercy", turnTimer: 0, botSpeed: "instant" } as const;

/** Three people at a started No Mercy table, the first one to move. */
function started(names = ["Ann", "Ben", "Cid"]) {
  const t = table(NO_MERCY);
  const people = names.map((n) => t.join(n));
  people[0]!.say("START_GAME");
  const players = people.map((c) => t.game.players.find((p) => p.id === c.id)!);
  for (const p of players) p.hand = [money(1)];
  return { ...t, people, players };
}

describe("No Mercy over the wire: the lobby", () => {
  test("a room can be created as No Mercy", () => {
    const { game, rooms } = table(NO_MERCY);
    expect(game.settings).toMatchObject({ mode: "noMercy", allowDuplicateSets: false });
    rooms.setRoomVisibility(game.id, true);
  });

  test("the sixth seat is refused, for a person and for a bot", () => {
    const { game, join, rooms } = table(NO_MERCY);
    const host = join("Host");
    host.say("SET_ROOM_VISIBILITY", { isPublic: true });
    for (let i = 0; i < 3; i++) host.say("ADD_BOT");
    join("Ann");
    expect(game.players).toHaveLength(5);
    expect(rooms.listPublicRooms()[0]).toMatchObject({
      maxPlayers: 5,
      joinable: false,
      settings: { mode: "noMercy" },
    });
    expect(join("Late").errors()).toEqual(["Game is full"]);
    host.errors();
    host.say("ADD_BOT");
    expect(host.errors()).toEqual(["Game is full"]);
  });

  test("six people cannot switch to it, and nonsense is no mode", () => {
    const { game, join } = table();
    const host = join("Host");
    for (let i = 0; i < 5; i++) host.say("ADD_BOT");
    host.say("UPDATE_SETTINGS", { settings: { mode: "noMercy" } });
    expect(host.errors()[0]).toContain("up to 5");
    host.say("UPDATE_SETTINGS", { settings: { mode: "mercy" } });
    expect(game.settings.mode).toBe("house");
    host.say("REMOVE_PLAYER", { playerIdToRemove: game.players[5]!.id });
    host.say("UPDATE_SETTINGS", { settings: { mode: "noMercy" } });
    expect(host.state().settings.mode).toBe("noMercy");
    expect(host.state()).not.toHaveProperty("houseRules");
  });
});

describe("No Mercy over the wire: what each player is told", () => {
  test("Tough Luck shows its cards to two people only", () => {
    const { people, players, game, connect } = started();
    const [ann, ben, cid] = people as [Client, Client, Client];
    game.isPublic = true;
    const watcher = connect();
    watcher.say("SPECTATE_ROOM", { roomCode: game.id });
    const secret = [property(PropertyColor.Red), property(PropertyColor.Pink)];
    const strike = card(CardType.ToughLuck, 5);
    players[1]!.hand = [...secret, money(5)];
    players[0]!.hand.push(strike);
    const from = [cid, watcher].map((c) => c.received.length);
    ann.say("PLAY_ACTION_CARD", {
      action: "toughLuck",
      cardId: strike.id,
      targetPlayerId: ben.id,
      category: "property",
    });
    ben.say("ACCEPT_ACTION");

    const event = (c: Client) =>
      c.state().events.find((e) => e.kind === "toughLuck")!;
    for (const c of [ann, ben]) expect(event(c).cards).toEqual(secret);
    [cid, watcher].forEach((c, i) => {
      expect(event(c)).toMatchObject({ category: "property", amount: 2 });
      const heard = JSON.stringify(c.received.slice(from[i]));
      for (const s of secret) expect(heard).not.toContain(`"${s.id}"`);
    });
  });

  test("a repaid card and whose move it is survive a reconnect", () => {
    const { people, players, game, join } = started();
    const [ann, ben] = people as [Client, Client, Client];
    players[1]!.debtChips = [ann.id, null, null];
    ann.say("END_TURN");
    const yoink = card(CardType.Yoink, 2);
    players[1]!.hand = [yoink, money(1)];
    ben.say("END_TURN");
    expect(ben.errors()).toEqual(["Repay your debts first"]);
    ben.say("REPAY_DEBT", { holderId: ann.id, cardId: yoink.id });

    ann.close();
    const back = join("Ann", { reconnectToken: ann.token });
    expect(back.id).toBe(ann.id);
    expect(back.state().turn!.receivedCard).toMatchObject({
      playerId: ann.id,
      card: { id: yoink.id },
    });
    back.say("USE_RECEIVED_CARD", {
      play: { action: "yoink", cardId: yoink.id, targetPlayerId: ben.id },
    });
    expect(back.errors()).toEqual([]);
    ben.say("PAY_WITH_CARDS", { cardIds: [] });
    expect(ben.state().players[1]!.debtChips).toEqual([ann.id, null, null]);
    expect(game.turn).toMatchObject({ playerId: ben.id, phase: "play" });
  });

  test("everybody hears of a win by gift", () => {
    const { people, players } = started();
    const [ann, ben, cid] = people as [Client, Client, Client];
    const [utility, green] = [
      property(PropertyColor.Utility),
      property(PropertyColor.Green),
    ];
    players[1]!.properties = [
      pile(PropertyColor.Utility, [utility]),
      pile(PropertyColor.Green, [green]),
    ];
    players[2]!.properties = [
      fullSet(PropertyColor.Red),
      fullSet(PropertyColor.Brown),
      pile(PropertyColor.Utility, [property(PropertyColor.Utility)]),
    ];
    const repo = card(CardType.Repossession, 5);
    players[0]!.hand.push(repo);
    ann.say("PLAY_ACTION_CARD", {
      action: "repossession",
      cardId: repo.id,
      targetPlayerId: ben.id,
    });
    ben.say("GIVE_AWAY", {
      keepCardId: green.id,
      gifts: { [utility.id]: cid.id },
    });
    for (const c of people) {
      expect(
        c.received.find((m) => m.type === "GAME_ENDED")?.payload.winnerId,
      ).toBe(cid.id);
    }
  });

  test("the new messages do nothing at a house table", () => {
    const { join, game } = table();
    const [host, ann] = [join("Host"), join("Ann")];
    host.say("START_GAME");
    const before = JSON.stringify(game.players);
    host.say("REPAY_DEBT", { holderId: ann.id, cardId: "x" });
    host.say("USE_RECEIVED_CARD", {});
    host.say("GIVE_AWAY", { keepCardId: "x", gifts: {} });
    host.say("GIVE_AWAY");
    expect(host.errors()).toHaveLength(4);
    expect(JSON.stringify(game.players)).toBe(before);
  });
});

test("a No Mercy game comes back from a snapshot mid-debt", () => {
  const { players, people, game } = started();
  const [ann, ben] = people as [Client, Client, Client];
  players[1]!.debtChips = [ann.id, null, null];
  ann.say("END_TURN");
  const yoink = card(CardType.Yoink, 2);
  players[1]!.hand = [yoink];
  ben.say("REPAY_DEBT", { holderId: ann.id, cardId: yoink.id });

  const saved: GameState = JSON.parse(JSON.stringify(game));
  const store: RoomStore = {
    load: (): RoomSnapshot => ({ version: 1, savedAt: Date.now(), rooms: [saved] }),
    save() {},
    clear() {},
  };
  const after = new RoomManager(store);
  try {
    expect(after.restore()).toEqual([game.id]);
    const { player, reclaimed } = after.joinRoom(game.id, "Ann", {
      reconnectToken: ann.token,
    });
    expect(reclaimed).toBe(true);
    after.getEngine().noMercy.useReceivedCard(after.getRoom(game.id)!, player.id);
    expect(player.bank.map((c) => c.id)).toEqual([yoink.id]);
  } finally {
    after.destroy();
  }
});

/** Somebody who only ever does what the game insists on. */
function passive(client: Client, game: GameState): void {
  const turn = game.turn;
  if (!turn) return;
  const me = game.players.find((p) => p.id === client.id)!;
  const wild = turn.pendingWildcardAssignments?.find((a) => a.playerId === me.id);
  const action = turn.pendingAction;
  const open =
    action && getOpenResponses(action).find((o) => o.responderId === me.id);
  if (wild) {
    client.say("ASSIGN_RECEIVED_WILDCARD", {
      cardId: wild.cardId,
      color: wild.availableColors[0],
    });
  } else if (turn.receivedCard?.playerId === me.id) {
    client.say("USE_RECEIVED_CARD", {});
  } else if (action && open) {
    const shacks = me.properties.flatMap((s) => (s.shack ? [s.shack] : []));
    const table = me.properties.flatMap((s) => s.cards);
    const payable = [...me.bank, ...shacks, ...table.filter((c) => c.value > 0)];
    if (open.chain) client.say("ACCEPT_ACTION");
    else if (action.type === "repossession" || action.type === "taxCollector") {
      const pile = action.type === "taxCollector" ? me.bank : table;
      const to = action.sourcePlayerId;
      client.say("GIVE_AWAY", {
        keepCardId: pile[0]!.id,
        gifts: Object.fromEntries(pile.slice(1).map((c) => [c.id, to])),
      });
    } else if (action.amount) {
      client.say("PAY_WITH_CARDS", { cardIds: payable.map((c) => c.id) });
    } else client.say("ACCEPT_ACTION");
  } else if (turn.playerId === me.id && turn.phase === "play") {
    const due = (turn.debtsDue ?? [])
      .map((i) => me.debtChips![i])
      .find((id) => id);
    const card = me.hand[0];
    if (due && card && turn.cardsPlayed < 3) {
      client.say("REPAY_DEBT", { holderId: due, cardId: card.id });
    } else if (me.hand.length > 7) {
      client.say("DISCARD_CARDS", { cardIds: [me.hand[0]!.id] });
    } else if (card && turn.cardsPlayed < 3 && card.type === CardType.Money) {
      client.say("PLAY_CARD_TO_BANK", { cardId: card.id });
    } else client.say("END_TURN");
  }
}

test("whole games with a person among bots run to the end", async () => {
  for (const bots of [1, 2, 4]) {
    for (let i = 0; i < 5; i++) {
      const { game, join } = table(NO_MERCY);
      const host = join("Host");
      for (let b = 0; b < bots; b++) host.say("ADD_BOT");
      host.say("START_GAME");
      await until(() => {
        if (game.phase === GamePhase.Playing) passive(host, game);
        return game.phase === GamePhase.Finished;
      }, 20_000);
      expect(host.errors()).toEqual([]);
      expect(game.winner).toBeTruthy();
      closeTables();
    }
  }
}, 60_000);
