// Turns the server's events into short scenes and plays them one at a time.
// No React and no drawing in here, so the rules can be tested on their own.
import type { Card, ClientGameState, GameEvent, PropertyColor } from "../types/game";
import { mustAnswer } from "../types/game";
import { payerRows, type PayerStatus } from "./events";

export interface Parcel {
  playerId: string;
  /** What this player sends. */
  cards: Card[];
  amount: number;
  /** Cards only the two involved may see. */
  hidden?: number;
  /** A debt chip goes along. */
  debt?: boolean;
}

export interface Delivery {
  id: number;
  kind: "payment" | "nothing" | "slyDeal" | "forceDeal" | "dealBreaker" | "justSayNo"
    // No Mercy
    | "debtTaken" | "debtRepaid" | "heist" | "marketCrash" | "superSlyDeal" | "toughLuck" | "unfairTrade" | "gaveAway";
  /** Who ends up with the cards. For a refusal, who was refused. */
  toId?: string;
  /** gaveAway: who hands the cards round. Then each parcel names a receiver. */
  fromId?: string;
  parcels: Parcel[];
  /** forceDeal and unfairTrade: what the receiver hands over in return. */
  back?: Card[];
  color?: PropertyColor;
  reason?: GameEvent["reason"];
  ms: number;
}

/** What a charge to several people came to, once everyone has answered. */
export interface Receipt {
  /** The event that started it. */
  id: number;
  toId: string;
  kind: "rent" | "birthday";
  color?: PropertyColor;
  rows: PayerStatus[];
  total: number;
}

/** The latest charge to several people, when it is settled. */
export function receiptOf(state: ClientGameState): Receipt | null {
  const events = state.events ?? [];
  const charge = events.filter((e) => e.kind === "rentCharged" || e.kind === "birthday" || e.kind === "debtCharged").at(-1);
  if (!charge || charge.kind === "debtCharged" || charge.targetId) return null;
  const pending = state.turn?.pendingAction;
  if (pending?.sourcePlayerId === charge.actorId && state.players.some((p) => mustAnswer(pending, p.id))) return null;
  const rows = payerRows(state, charge.actorId, events.slice(events.indexOf(charge) + 1), charge);
  if (rows.length < 2) return null;
  return {
    id: charge.id, toId: charge.actorId, kind: charge.kind === "birthday" ? "birthday" : "rent", color: charge.color, rows,
    total: rows.reduce((sum, r) => sum + (r.amount ?? 0), 0),
  };
}

const SHOWN: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "justSayNo", "debtTaken", "debtRepaid", "heist", "marketCrash", "superSlyDeal", "toughLuck", "unfairTrade", "gaveAway"];
/** A chip that went along with a payment is part of that scene. */
const isShown = (e: GameEvent) => SHOWN.includes(e.kind) && (e.kind !== "debtTaken" || e.reason === "forcedDebt");
/** One card played on several people is one scene. */
const FROM_MANY: GameEvent["kind"][] = ["heist", "marketCrash", "superSlyDeal"];

const paidWith = (e: GameEvent): Parcel => ({ playerId: e.actorId, cards: [...(e.cards ?? []), ...(e.along ?? [])], amount: e.amount ?? 0, debt: e.debt });
/** Older than this when it reaches us, it is history and only in the log. */
const FRESH_MS = 6000;
/** Held back by a question the player had to answer, it may be a little older. */
const HELD_MS = 20000;

/** How long the receipt of a charge stays, for reading it line by line. */
const receiptMs = (r: Receipt) => 5000 + 1500 * r.rows.length;
/** A tap this soon was meant for something else. */
const TOO_SOON = 900;

const TIME = { one: 1700, many: 2000, brief: 1200, hurry: 1200 };

/** Takes the next scene off the front of the queue. Payments to the same
 *  person arrive together, so a birthday is one scene and not five. */
export function nextDelivery(queue: GameEvent[]): { scene: Delivery; rest: GameEvent[] } | null {
  const [first, ...later] = queue;
  if (!first) return null;
  const busy = later.length > 0;
  const base = { id: first.id, color: first.color, reason: first.reason };

  if (first.kind === "payment") {
    const together = [first, ...later.filter((e) => e.kind === "payment" && e.targetId === first.targetId && e.reason === first.reason)];
    const rest = later.filter((e) => !together.includes(e));
    const paid = together.filter((e) => (e.cards?.length ?? 0) > 0 || e.debt);
    const parcels = (paid.length ? paid : together).map(paidWith);
    return {
      scene: {
        ...base, kind: paid.length ? "payment" : "nothing", toId: first.targetId, parcels,
        ms: !paid.length ? TIME.brief : parcels.length > 1 ? TIME.many : rest.length ? TIME.hurry : TIME.one,
      },
      rest,
    };
  }
  if (first.kind === "justSayNo") {
    return { scene: { ...base, kind: "justSayNo", toId: first.targetId, parcels: [{ playerId: first.actorId, cards: first.cards ?? [], amount: 0 }], ms: TIME.brief }, rest: later };
  }
  if (FROM_MANY.includes(first.kind) || first.kind === "gaveAway") {
    const gives = first.kind === "gaveAway";
    // The same person twice means that the card was played again.
    const together = [first];
    for (const e of later) {
      if (e.kind !== first.kind || e.actorId !== first.actorId) continue;
      if (together.some((o) => o.targetId === e.targetId)) break;
      together.push(e);
    }
    const rest = later.filter((e) => !together.includes(e));
    return {
      scene: {
        ...base, kind: first.kind as "heist", ...(gives ? { fromId: first.actorId } : { toId: first.actorId }),
        parcels: together.map((e) => ({ playerId: e.targetId ?? "", cards: e.cards ?? [], amount: 0 })),
        ms: together.length > 1 || (first.cards?.length ?? 0) > 3 ? TIME.many : rest.length ? TIME.hurry : TIME.one,
      },
      rest,
    };
  }
  if (first.kind === "debtRepaid") {
    return { scene: { ...base, kind: "debtRepaid", toId: first.targetId, parcels: [{ playerId: first.actorId, cards: first.cards ?? [], amount: 0 }], ms: busy ? TIME.hurry : TIME.one }, rest: later };
  }
  if (first.kind === "debtTaken" || first.kind === "toughLuck") {
    const parcel = { playerId: first.targetId ?? "", cards: first.cards ?? [], amount: 0, debt: first.kind === "debtTaken", hidden: first.cards ? 0 : (first.amount ?? 0) };
    return { scene: { ...base, kind: first.kind, toId: first.actorId, parcels: [parcel], ms: busy ? TIME.hurry : TIME.one }, rest: later };
  }
  if (first.kind === "unfairTrade") {
    return { scene: { ...base, kind: "unfairTrade", toId: first.actorId, parcels: [{ playerId: first.targetId ?? "", cards: first.cards ?? [], amount: 0 }], back: first.cardsBack, ms: TIME.many }, rest: later };
  }
  const cards = first.cards ?? [];
  const swap = first.kind === "forceDeal";
  return {
    scene: {
      ...base, kind: first.kind as "slyDeal", toId: first.actorId,
      parcels: [{ playerId: first.targetId ?? "", cards: swap ? cards.slice(0, 1) : cards, amount: 0 }],
      back: swap ? cards.slice(1) : undefined,
      ms: busy ? TIME.hurry : swap || first.kind === "dealBreaker" ? TIME.many : TIME.one,
    },
    rest: later,
  };
}

/** A scene with several payers names a total, so it has to carry everyone who
 *  has paid that charge by now, also those who were shown on their own. */
export function withEarlier(scene: Delivery, events: GameEvent[]): Delivery {
  if (scene.kind !== "payment" || scene.parcels.length < 2) return scene;
  const last = events.findIndex((e) => e.id === scene.id);
  const start = events.slice(0, last + 1).map((e) => ["rentCharged", "birthday", "debtCharged"].includes(e.kind) && e.actorId === scene.toId).lastIndexOf(true);
  if (last < 0 || start < 0) return scene;
  const earlier = events.slice(start, last)
    .filter((e) => e.kind === "payment" && e.targetId === scene.toId && (!!e.cards?.length || e.debt) && !scene.parcels.some((p) => p.playerId === e.actorId))
    .map(paidWith);
  return { ...scene, parcels: [...earlier, ...scene.parcels] };
}

export class DeliveryQueue {
  private queue: GameEvent[] = [];
  private events: GameEvent[] = [];
  private seen: number | null = null;
  private room = "";
  private held = false;
  private clock = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private scene: Delivery | null = null;
  private next: Receipt | null = null;
  private shown: Receipt | null = null;
  private shownAt = 0;
  private known = 0;
  private mine = false;
  private receiptTimer: ReturnType<typeof setTimeout> | undefined;

  /** Extra time per scene, for people who get a still picture instead. */
  private readonly extra: number;
  constructor(extra = 0) { this.extra = extra; }

  current = () => this.scene;
  receipt = () => this.shown;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  /** Whatever is in the first list was there before we were, so it is skipped. */
  push(room: string, events: GameEvent[], serverNow: number, receipt: Receipt | null = null, mine = false) {
    const latest = events.at(-1)?.id ?? 0;
    this.clock = serverNow;
    this.events = events;
    if (this.seen === null || this.room !== room) {
      this.room = room;
      this.seen = latest;
      this.known = receipt?.id ?? 0;
      return;
    }
    if (receipt && receipt.id !== this.known) {
      this.known = receipt.id;
      this.next = receipt;
    }
    // Whoever collected keeps it until their next tap, or their turn is over.
    if (mine !== this.mine) {
      this.mine = mine;
      if (this.shown) this.expire(this.shown);
    }
    const since = this.seen;
    this.seen = Math.max(since, latest);
    this.queue.push(...events.filter((e) => e.id > since && isShown(e) && serverNow - e.at < FRESH_MS));
    this.play();
  }

  /** While held nothing new starts: someone is waiting for this player. */
  hold(held: boolean) {
    this.held = held;
    if (!held) {
      this.queue = this.queue.filter((e) => this.clock - e.at < HELD_MS);
      this.play();
    }
  }

  /** The next tap after it was read puts it away. */
  tapped() {
    if (this.shown && Date.now() - this.shownAt > TOO_SOON) this.putAway();
  }

  private expire(receipt: Receipt) {
    clearTimeout(this.receiptTimer);
    if (!this.mine) this.receiptTimer = setTimeout(() => this.putAway(), receiptMs(receipt));
  }

  private putAway() {
    clearTimeout(this.receiptTimer);
    this.shown = null;
    this.listeners.forEach((l) => l());
  }

  stop() {
    clearTimeout(this.timer);
    clearTimeout(this.receiptTimer);
    this.shown = this.next = null;
    this.timer = undefined;
    this.scene = null;
    this.queue = [];
    this.seen = null;
  }

  private play() {
    if (this.scene || this.held) return;
    const next = nextDelivery(this.queue);
    if (!next) {
      // After the last van, what it all came to.
      if (this.next) {
        this.shown = this.next;
        this.next = null;
        this.shownAt = Date.now();
        this.expire(this.shown);
        this.listeners.forEach((l) => l());
      }
      return;
    }
    this.queue = next.rest;
    this.show({ ...withEarlier(next.scene, this.events), ms: next.scene.ms + this.extra });
    this.timer = setTimeout(() => {
      this.show(null);
      this.play();
    }, next.scene.ms + this.extra);
  }

  private show(scene: Delivery | null) {
    this.scene = scene;
    this.listeners.forEach((l) => l());
  }
}
