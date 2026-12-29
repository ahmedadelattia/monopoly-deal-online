import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Card } from "../../types/game";
import { GameCard } from "../cards/GameCard";
import type { LayoutMode } from "../../hooks/useLayout";

const GAP = 6;
const MAX: Record<LayoutMode, number> = { phone: 92, split: 76, wide: 116, rail: 118 };
const MIN = 68;
/** Most of the screen a hand of many rows may take. */
const SHARE = 0.38;

/** Cards never overlap sideways. When a row is full the hand adds a tier
 *  behind it, which still shows each card's value and whole name. */
export function handLayout(count: number, room: number, mode: LayoutMode, height: number) {
  const max = mode === "rail" && height < 800 ? 98 : MAX[mode];
  let cols = Math.max(1, count);
  let tiers = 1;
  let w = max;
  for (; tiers <= 5; tiers++) {
    cols = Math.ceil(Math.max(1, count) / tiers);
    w = Math.min(max, Math.floor((room - GAP * (cols - 1)) / cols));
    if (w >= MIN) break;
  }
  w = Math.max(60, w);
  const sizes = () => ({ peek: Math.ceil(Math.max(54, w * 0.72)), h: Math.ceil(w * 1.46) });
  if (tiers > 1) {
    cols = Math.max(cols, Math.floor((room + GAP) / (MIN + GAP)));
    tiers = Math.ceil(count / cols);
    cols = Math.ceil(count / tiers);
    w = Math.min(max, Math.floor((room - GAP * (cols - 1)) / cols));
    while (w > MIN && sizes().h + (tiers - 1) * sizes().peek > height * SHARE) w--;
  }
  const { peek, h } = sizes();
  return { cols, tiers, w, peek, height: count === 0 ? 0 : h + (tiers - 1) * peek };
}

export function Hand({ cards, mode, selected, disabledLook, nopeId, onPick, onDragCard }: {
  cards: Card[];
  mode: LayoutMode;
  selected: Set<string>;
  disabledLook: boolean;
  nopeId: string | null;
  onPick: (card: Card) => void;
  onDragCard?: (e: React.PointerEvent, card: Card) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(300);
  const [height, setHeight] = useState(800);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setRoom(el.clientWidth);
      setHeight(window.innerHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep keyboard focus in the hand when the focused card leaves it.
  const lastFocus = useRef(-1);
  const count = cards.length;
  useEffect(() => {
    if (lastFocus.current < 0 || document.activeElement !== document.body) return;
    const all = ref.current?.querySelectorAll<HTMLElement>("button");
    all?.[Math.min(lastFocus.current, all.length - 1)]?.focus();
  }, [count]);

  const lay = handLayout(count, room, mode, height);
  const onKey = (e: KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
    const step = { ArrowRight: rtl, ArrowLeft: -rtl, ArrowUp: -lay.cols, ArrowDown: lay.cols }[e.key];
    if (!step) return;
    const next = ref.current?.querySelectorAll<HTMLElement>("button")[i + step];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <div ref={ref} style={{ position: "relative", height: lay.height }} data-tiers={lay.tiers}>
      {cards.map((card, i) => {
        const tier = Math.floor(i / lay.cols);
        // Every tier shares one set of columns, so no card peeks through a gap.
        const rowWidth = lay.cols * lay.w + (lay.cols - 1) * GAP;
        const on = selected.has(card.id);
        return (
          <div
            key={card.id}
            className={`hand-tier${nopeId === card.id ? " nope" : ""}`}
            data-dim={disabledLook || undefined}
            onFocus={() => { lastFocus.current = i; }}
            onBlur={() => { if (document.activeElement !== document.body) lastFocus.current = -1; }}
            style={{
              insetInlineStart: (room - rowWidth) / 2 + (i - tier * lay.cols) * (lay.w + GAP),
              top: tier * lay.peek, zIndex: tier + 1,
              transform: on ? "translateY(-6px)" : undefined,
            }}
          >
            <GameCard
              card={card} width={lay.w} selected={on}
              onClick={() => onPick(card)}
              onKeyDown={(e) => onKey(e, i)}
              onPointerDown={onDragCard && ((e) => onDragCard(e, card))}
              style={{ touchAction: "none" }}
            />
          </div>
        );
      })}
    </div>
  );
}
