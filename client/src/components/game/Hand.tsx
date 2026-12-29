import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Card } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { GameCard } from "../cards/GameCard";
import { GAP, type Rack } from "./rack";

export function Hand({ cards, rack, width, selected, picked, quiet, spent, nopeId, onPick, onDragCard }: {
  cards: Card[];
  rack: Rack;
  width: number;
  /** Chosen to discard. */
  selected: Set<string>;
  /** Taken out of the rack and shown large. */
  picked: string | null;
  /** Nothing can be played now. */
  quiet: boolean;
  /** My turn, but there is no play left for any of these. */
  spent?: boolean;
  nopeId: string | null;
  onPick: (card: Card) => void;
  onDragCard?: (e: PointerEvent, card: Card) => void;
}) {
  const { t } = useCardText();
  const ref = useRef<HTMLDivElement>(null);
  // Keep keyboard focus in the hand when the focused card leaves it.
  const lastFocus = useRef(-1);
  const count = cards.length;
  useEffect(() => {
    if (lastFocus.current < 0 || document.activeElement !== document.body) return;
    const all = ref.current?.querySelectorAll<HTMLElement>("button");
    all?.[Math.min(lastFocus.current, all.length - 1)]?.focus();
  }, [count, picked]);

  const { cols, rows, w, peek, last } = rack;
  const onKey = (e: KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
    const down = i < cols - spare ? cols - spare : cols;
    const step = { ArrowRight: rtl, ArrowLeft: -rtl, ArrowUp: i < 2 * cols - spare ? spare - cols : -cols, ArrowDown: down }[e.key];
    const next = step && ref.current?.querySelectorAll<HTMLElement>("button")[i + step];
    if (!next) return;
    e.preventDefault();
    next.focus();
  };
  const spare = Math.max(0, rows * cols - count);
  const across = rows > 1 ? cols : count;
  const start = (width - across * w - (across - 1) * GAP) / 2;
  const tops = last === peek;
  return (
    <div ref={ref} className="rack" style={{ height: rack.height }} data-quiet={quiet || undefined} data-spent={spent || undefined}>
      {cards.map((card, i) => {
        // A short row stands at the back, so no cut card is left uncovered.
        const row = Math.floor((i + spare) / cols);
        const col = row === 0 ? i : (i + spare) % cols;
        const front = row === rows - 1 && !tops;
        const out = picked === card.id;
        const on = selected.has(card.id);
        return (
          <div
            key={card.id} className={`rack-slot${nopeId === card.id ? " nope" : ""}`} data-cut={!front || undefined} data-on={on || undefined}
            onFocus={() => { lastFocus.current = i; }} onBlur={() => { if (document.activeElement !== document.body) lastFocus.current = -1; }}
            style={{ insetInlineStart: start + col * (w + GAP), top: row * (peek + (tops ? 5 : 0)), width: w, height: front ? last : peek + (tops ? 0 : 6), zIndex: row + 1 }}
          >
            {out ? <button type="button" className="rack-gap" aria-pressed="true" onClick={() => onPick(card)} onKeyDown={(e) => onKey(e, i)}>{t.table.picked}</button> : (
              <GameCard
                card={card} width={w} form={front ? "full" : "strip"} selected={on} onClick={() => onPick(card)} onKeyDown={(e) => onKey(e, i)}
                onPointerDown={onDragCard && ((e) => onDragCard(e, card))} style={{ touchAction: "none" }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
