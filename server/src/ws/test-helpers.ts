import { RoomManager } from "../rooms/room-manager.ts";
import { createWebSocketHandlers } from "./websocket-handler.ts";
import type { ClientGameState, GameSettings } from "../models/types.ts";

/** Drives the real message handlers with fake sockets: no port, no server. */

const open: { stop(): void }[] = [];

export function closeTables(): void {
  for (const t of open.splice(0)) t.stop();
}

export interface Client {
  id: string;
  token: string;
  /** Every message received, oldest first. */
  received: any[];
  say(type: string, payload?: unknown): void;
  /** Error messages received since the last call. */
  errors(): string[];
  state(): ClientGameState;
  close(): void;
}

export function table(
  settings: Partial<GameSettings> = { turnTimer: 0 },
  rooms = new RoomManager(),
) {
  const { handlers, stopBroadcasting } = createWebSocketHandlers(rooms);
  open.push({
    stop() {
      stopBroadcasting();
      rooms.destroy();
    },
  });
  const game = rooms.createRoom({ settings });

  function connect(): Client {
    const ws: any = {
      data: {},
      send: (json: string) => client.received.push(JSON.parse(json)),
    };
    let seen = 0;
    const last = (type: string) =>
      client.received.filter((m) => m.type === type).at(-1)?.payload;
    const client: Client = {
      received: [],
      get id() {
        return last("ROOM_JOINED")?.playerId;
      },
      get token() {
        return last("ROOM_JOINED")?.reconnectToken;
      },
      say: (type, payload) =>
        handlers.message(ws, JSON.stringify({ type, payload })),
      errors() {
        const fresh = client.received.slice(seen);
        seen = client.received.length;
        return fresh
          .filter((m) => m.type === "ERROR")
          .map((m) => m.payload.message);
      },
      state: () =>
        client.received.filter((m) => m.payload?.state).at(-1)?.payload.state,
      close: () => handlers.close(ws),
    };
    handlers.open(ws);
    return client;
  }

  function join(name: string, extra: Record<string, unknown> = {}): Client {
    const client = connect();
    client.say("JOIN_ROOM", { roomCode: game.id, playerName: name, ...extra });
    return client;
  }

  return { rooms, game, connect, join };
}

export async function until(done: () => boolean, ms = 2000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!done()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
