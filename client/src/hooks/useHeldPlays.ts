import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SET_SIZE, PropertyColor, type Card, type ClientGameState, type ClientPlayer, type PropertySet } from "../types/game";
import type { Play } from "../components/game/aim";

/** How long a play can still be taken back. */
export const UNDO_MS = 1000;
/** A sent play the server never confirmed is forgotten after this. */
const FORGET_MS = 2500;

export interface HeldPlay {
  /** The card, and any Double the Rent that goes along with it. */
  cards: Card[];
  /** What it looks like on the table until the server answers. `used`
   *  covers everything whose result only the server knows. */
  as: "bank" | "property" | "building" | "used";
  color?: PropertyColor;
  /** Where taking it back returns to. Nothing means just the hand. */
  back?: Play | null;
  run: () => void;
}
interface Entry extends HeldPlay { key: number; sent: boolean }

function place(sets: PropertySet[], card: Card, color: PropertyColor): PropertySet[] {
  const at = sets.findIndex((s) => s.color === color && (color === PropertyColor.Unassigned || s.cards.length < SET_SIZE[color]));
  if (at < 0) return [...sets, { color, cards: [card], house: null, hotel: null }];
  return sets.map((s, i) => (i === at ? { ...s, cards: [...s.cards, card] } : s));
}

function build(sets: PropertySet[], card: Card, color: PropertyColor): PropertySet[] {
  const part = card.type as "house" | "hotel" | "shack";
  const full = sets.findIndex((s) => s.color === color && s.cards.length >= SET_SIZE[color] && !s[part]);
  const at = full >= 0 ? full : sets.findIndex((s) => s.color === color && !s[part]);
  return sets.map((s, i) => (i === at ? { ...s, [part]: card } : s));
}

function after(me: ClientPlayer, play: Entry): ClientPlayer {
  const gone = new Set(play.cards.map((c) => c.id));
  const hand = me.hand?.filter((c) => !gone.has(c.id));
  const next = { ...me, hand, handCount: hand?.length ?? me.handCount };
  const [card] = play.cards;
  if (play.as === "bank") next.bank = [...me.bank, card];
  if (play.as === "property" && play.color) next.properties = place(me.properties, card, play.color);
  if (play.as === "building" && play.color) next.properties = build(me.properties, card, play.color);
  return next;
}

/**
 * Plays go to the server a moment after the tap, so they can be taken back
 * without the server having to undo anything. Meanwhile `state` already shows
 * them done.
 */
export function useHeldPlays({ live, playerId, wait, ready, onLate }: {
  live: ClientGameState;
  playerId: string;
  /** Off sends every play at once. */
  wait: boolean;
  /** This player may play right now, as the server sees it. */
  ready: boolean;
  /** A held play could no longer be made. */
  onLate: () => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const waiting = useRef<{ entry: Entry; timer: ReturnType<typeof setTimeout> } | null>(null);
  const nextKey = useRef(0);
  const latest = useRef({ ready, onLate });
  useEffect(() => { latest.current = { ready, onLate }; });

  const forget = useCallback((key: number) => setEntries((all) => all.filter((e) => e.key !== key)), []);

  const send = useCallback((entry: Entry) => {
    entry.run();
    setEntries((all) => all.map((e) => (e.key === entry.key ? { ...e, sent: true } : e)));
    setTimeout(() => forget(entry.key), FORGET_MS);
  }, [forget]);

  /** Send what is still waiting. */
  const flush = useCallback(() => {
    const held = waiting.current;
    if (!held) return;
    clearTimeout(held.timer);
    waiting.current = null;
    if (latest.current.ready) return send(held.entry);
    forget(held.entry.key);
    latest.current.onLate();
  }, [send, forget]);

  const hold = useCallback((play: HeldPlay) => {
    flush();
    const entry = { ...play, key: nextKey.current++, sent: false };
    setEntries((all) => [...all, entry]);
    if (wait) waiting.current = { entry, timer: setTimeout(flush, UNDO_MS) };
    else send(entry);
  }, [flush, send, wait]);

  const undo = useCallback((): HeldPlay | null => {
    const held = waiting.current;
    if (!held) return null;
    clearTimeout(held.timer);
    waiting.current = null;
    forget(held.entry.key);
    return held.entry;
  }, [forget]);

  // Leaving the table still makes the last play.
  useEffect(() => flush, [flush]);

  const state = useMemo(() => {
    const mine = live.players.find((p) => p.id === playerId);
    if (!mine?.hand || !live.turn || live.turn.playerId !== playerId) return live;
    // A play the server has made is no longer in the hand it sends.
    const open = entries.filter((e) => mine.hand!.some((c) => c.id === e.cards[0].id));
    if (!open.length) return live;
    const me = open.reduce(after, mine);
    return {
      ...live,
      players: live.players.map((p) => (p === mine ? me : p)),
      turn: { ...live.turn, cardsPlayed: live.turn.cardsPlayed + open.reduce((n, e) => n + e.cards.length, 0) },
    };
  }, [live, entries, playerId]);

  const pending = entries.find((e) => !e.sent) ?? null;
  return { state, held: pending, hold, flush, undo };
}
