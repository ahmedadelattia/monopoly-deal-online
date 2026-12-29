import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GameEngine } from "../engine/game-engine.ts";
import { toClientState } from "../models/types.ts";
import { FileRoomStore } from "./room-store.ts";
import { RoomManager } from "./room-manager.ts";

let dir: string;
let path: string;
const managers: RoomManager[] = [];

function boot(): RoomManager {
  const manager = new RoomManager(new FileRoomStore(path));
  managers.push(manager);
  return manager;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "coopoly-seats-"));
  path = join(dir, "rooms.json");
});

afterEach(() => {
  for (const manager of managers.splice(0)) manager.destroy();
  rmSync(dir, { recursive: true, force: true });
});

function startedGame(manager: RoomManager) {
  const game = manager.createRoom();
  for (const name of ["Ada", "Grace"]) manager.joinRoom(game.id, name);
  manager.startGame(game.id);
  return game;
}

/** Rewrite the snapshot as a build from before tokens, hosts and events. */
function makeSnapshotOld() {
  const snapshot = JSON.parse(readFileSync(path, "utf8"));
  for (const room of snapshot.rooms) {
    delete room.hostId;
    delete room.events;
    delete room.lastEventId;
    for (const p of room.players) delete p.reconnectToken;
  }
  writeFileSync(path, JSON.stringify(snapshot));
}

describe("taking a seat back", () => {
  it("needs the token: the public player id is not enough", () => {
    const manager = boot();
    const game = startedGame(manager);
    const ada = game.players[0]!;
    ada.connected = false;
    expect(() =>
      manager.joinRoom(game.id, "Ada", { playerId: ada.id }),
    ).toThrow("already started");
    expect(ada.connected).toBe(false);

    const { player, reclaimed } = manager.joinRoom(game.id, "Ada", {
      reconnectToken: ada.reconnectToken,
    });
    expect(player).toBe(ada);
    expect(reclaimed).toBe(true);
  });

  it("needs the token after a restart as well", () => {
    const before = boot();
    const game = startedGame(before);
    before.persist();
    const after = boot();
    after.restore();
    expect(() =>
      after.joinRoom(game.id, "Ada", { playerId: game.players[0]!.id }),
    ).toThrow("already started");
  });

  it("never shows a token to anybody else", () => {
    const manager = boot();
    const game = startedGame(manager);
    const [ada, grace] = game.players;
    for (const viewer of [ada!.id, grace!.id, ""]) {
      const seen = JSON.stringify(toClientState(game, viewer));
      expect(seen).not.toContain(ada!.reconnectToken!);
      expect(seen).not.toContain(grace!.reconnectToken!);
    }
  });
});

describe("a snapshot from before these fields existed", () => {
  it("loads, names a host, and lets each player back in once", () => {
    const before = boot();
    const game = startedGame(before);
    before.persist();
    makeSnapshotOld();

    const after = boot();
    expect(after.restore()).toEqual([game.id]);
    const restored = after.getRoom(game.id)!;
    expect(restored.hostId).toBe(restored.players[0]!.id);
    expect(toClientState(restored, "").events).toEqual([]);

    const ada = restored.players[0]!;
    after.joinRoom(game.id, "Ada", { playerId: ada.id });
    after.joinRoom(game.id, "Grace");
    expect(restored.players.every((p) => p.connected)).toBe(true);
    // From here on they have tokens like everyone else.
    expect(ada.reconnectToken).toBeString();
    ada.connected = false;
    expect(() =>
      after.joinRoom(game.id, "Ada", { playerId: ada.id }),
    ).toThrow("already started");
  });
});

describe("the host", () => {
  it("is never a bot, and passes to a human when the host leaves", () => {
    const engine = new GameEngine();
    const state = engine.createGame("000000");
    engine.addPlayer(state, "Botty", { isBot: true });
    expect(state.hostId).toBeNull();
    const ada = engine.addPlayer(state, "Ada");
    const grace = engine.addPlayer(state, "Grace");
    expect(state.hostId).toBe(ada.id);
    engine.removePlayer(state, ada.id);
    expect(state.hostId).toBe(grace.id);
    expect(
      toClientState(state, "").players.map((p) => p.isHost),
    ).toEqual([false, true]);
  });
});
