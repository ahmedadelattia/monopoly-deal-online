// Reads the server's list of public events.
import type { Card, ClientGameState, GameEvent } from "../types/game";

const CHARGES: GameEvent["kind"][] = ["rentCharged", "debtCharged", "birthday"];

export interface PayerStatus {
  playerId: string;
  status: "choosing" | "paid" | "saidNo" | "done";
  amount?: number;
  cards?: Card[];
}

/** The latest charge this player made, and how each person answered. */
export function collectionFor(state: ClientGameState, collectorId: string) {
  const events = state.events;
  let start = -1;
  events.forEach((e, i) => {
    if (e.actorId === collectorId && CHARGES.includes(e.kind)) start = i;
  });
  if (start < 0) return null;
  const charge = events[start];
  return { charge, rows: payerRows(state, collectorId, events.slice(start + 1), charge) };
}

export function payerRows(
  state: ClientGameState,
  sourceId: string,
  since: GameEvent[],
  charge?: GameEvent,
): PayerStatus[] {
  const pending = state.turn?.pendingAction;
  const live = pending?.sourcePlayerId === sourceId ? pending : null;
  const ids = live
    ? live.targetPlayerIds
    : charge?.targetId
      ? [charge.targetId]
      : [...new Set(since.filter((e) => e.targetId === sourceId && (e.kind === "payment" || e.kind === "justSayNo")).map((e) => e.actorId))];
  return ids.map((playerId) => {
    const paid = since.find((e) => e.kind === "payment" && e.actorId === playerId && e.targetId === sourceId);
    if (paid) return { playerId, status: "paid", amount: paid.amount, cards: paid.cards };
    const no = since.some((e) => e.kind === "justSayNo" && e.actorId === playerId);
    if (live && !live.respondedPlayerIds.includes(playerId)) {
      return { playerId, status: no ? "saidNo" : "choosing" };
    }
    return { playerId, status: no ? "saidNo" : "done" };
  });
}
