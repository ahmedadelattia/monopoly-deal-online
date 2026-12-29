// Reads the server's list of public events.
import { mustAnswer, type Card, type ClientGameState, type GameEvent } from "../types/game";

const CHARGES: GameEvent["kind"][] = ["rentCharged", "debtCharged", "birthday"];

export interface PayerStatus {
  playerId: string;
  status: "choosing" | "paid" | "saidNo" | "done";
  amount?: number;
  cards?: Card[];
  /** It fell short, and a debt chip went along. */
  debt?: boolean;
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
    if (paid) return { playerId, status: "paid", amount: paid.amount, cards: paid.cards, debt: paid.debt };
    const no = since.some((e) => e.kind === "justSayNo" && e.actorId === playerId);
    // Their Just Say No was answered with another one, so it is up to them again.
    if (live && mustAnswer(live, playerId)) return { playerId, status: "choosing" };
    return { playerId, status: no ? "saidNo" : "done" };
  });
}
