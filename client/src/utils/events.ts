// Public history of the table. A server that sends `state.events` is the
// authority. For one that doesn't, the same list is worked out by comparing
// consecutive snapshots, so payments and steals are still attributed.
import type {
  Card,
  ClientGameState,
  ClientPlayer,
  GameEvent,
} from "../types/game";

type GameEventKind = GameEvent["kind"];

const KEEP = 40;

type Place = { owner: string; card: Card; where: "bank" | "property" };

function tableCards(state: ClientGameState): Map<string, Place> {
  const map = new Map<string, Place>();
  for (const p of state.players) {
    for (const card of p.bank) map.set(card.id, { owner: p.id, card, where: "bank" });
    for (const set of p.properties) {
      for (const card of [...set.cards, set.house, set.hotel]) {
        if (card) map.set(card.id, { owner: p.id, card, where: "property" });
      }
    }
  }
  return map;
}

const handSize = (p: ClientPlayer) => p.hand?.length ?? p.handCount;
const total = (cards: Card[]) => cards.reduce((sum, c) => sum + c.value, 0);

function derive(prev: ClientGameState, next: ClientGameState): GameEvent[] {
  const out: GameEvent[] = [];
  const at = next.serverNow ?? next.lastActivityAt;
  const base = prev.events?.length ? prev.events[prev.events.length - 1].id : 0;
  const add = (kind: GameEventKind, actorId: string, rest: Partial<GameEvent> = {}) =>
    out.push({ id: base + out.length + 1, at, kind, actorId, ...rest });

  const was = prev.turn?.pendingAction;
  const now = next.turn?.pendingAction;
  const before = tableCards(prev);
  const after = tableCards(next);

  // Cards that changed hands, grouped by who gave them to whom.
  const moves = new Map<string, Card[]>();
  const fresh: Place[] = [];
  for (const [id, place] of after) {
    const old = before.get(id);
    if (!old) fresh.push(place);
    else if (old.owner !== place.owner) {
      const key = `${old.owner}>${place.owner}`;
      moves.set(key, [...(moves.get(key) ?? []), place.card]);
    }
  }
  const oldPile = new Set(prev.discardPile.map((c) => c.id));
  const thrown = next.discardPile.filter((c) => !oldPile.has(c.id));

  const noes = thrown.filter((c) => c.type === "justSayNo");
  if (noes.length) {
    const chain = now?.justSayNoChain ?? now?.justSayNoChains?.at(-1);
    const actor = chain?.targetPlayerId ?? was?.targetPlayerIds[0];
    if (actor) add("justSayNo", actor, { cards: noes, targetId: (now ?? was)?.sourcePlayerId });
  }

  const steal = was && ["slyDeal", "forceDeal", "dealBreaker"].includes(was.type);
  for (const [key, cards] of moves) {
    const [from, to] = key.split(">");
    if (steal) {
      if (from === was.sourcePlayerId) continue; // the swapped-back half
      const given = moves.get(`${to}>${from}`) ?? [];
      add(was.type as GameEventKind, to, {
        targetId: from,
        cards: was.type === "forceDeal" ? [...cards, ...given] : cards,
      });
    } else {
      const reason = was?.type as GameEvent["reason"];
      add("payment", from, {
        targetId: to, cards, amount: total(cards), owed: was?.amount, reason, color: was?.color,
      });
    }
  }

  const active = prev.turn?.playerId;
  if (active) {
    const mine = fresh.filter((f) => f.owner === active);
    for (const f of mine) {
      add(f.where === "bank" ? "banked" : "played", active, { cards: [f.card], amount: f.card.value });
    }
    const others = thrown.filter((c) => c.type !== "justSayNo");
    const isCharge = now && !was;
    const handBefore = prev.players.find((p) => p.id === active);
    const handAfter = next.players.find((p) => p.id === active);
    const looksLikeDiscard =
      others.length > 0 && !isCharge && handBefore && handAfter &&
      next.turn?.cardsPlayed === prev.turn?.cardsPlayed &&
      handSize(handBefore) - handSize(handAfter) === others.length;
    if (looksLikeDiscard) add("discarded", active, { cards: others });
    else if (others.length > 0 && !isCharge) add("played", active, { cards: others });
  }

  if (now && !was) {
    const kind = { rent: "rentCharged", debtCollector: "debtCharged", birthday: "birthday" }[
      now.type as string
    ] as GameEventKind | undefined;
    if (kind) {
      add(kind, now.sourcePlayerId, {
        amount: now.amount, color: now.color,
        targetId: now.targetPlayerIds.length === 1 ? now.targetPlayerIds[0] : undefined,
      });
    } else if (now.targetPlayerIds[0]) {
      add("played", now.sourcePlayerId, {
        targetId: now.targetPlayerIds[0], cards: thrown.filter((c) => c.type === now.type),
      });
    }
  }
  if (next.turn && next.turn.playerId !== active) add("turnStarted", next.turn.playerId);
  if (next.winner && !prev.winner) add("won", next.winner);
  return out;
}

export function mergeEvents(
  prev: ClientGameState | null,
  next: ClientGameState,
): ClientGameState {
  if (next.events) return next;
  if (!prev || prev.id !== next.id || prev.startedAt !== next.startedAt) {
    return next.turn
      ? { ...next, events: [{ id: 1, at: next.lastActivityAt, kind: "turnStarted", actorId: next.turn.playerId }] }
      : { ...next, events: [] };
  }
  return { ...next, events: [...(prev.events ?? []), ...derive(prev, next)].slice(-KEEP) };
}

const CHARGES: GameEventKind[] = ["rentCharged", "debtCharged", "birthday"];

export interface PayerStatus {
  playerId: string;
  status: "choosing" | "paid" | "saidNo" | "done";
  amount?: number;
  cards?: Card[];
}

/** The latest charge this player made, and how each person answered. */
export function collectionFor(state: ClientGameState, collectorId: string) {
  const events = state.events ?? [];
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
