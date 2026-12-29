// Works out how a player's sets and bank are laid out in the space there is.
// There are two styles and nothing in between: whole stacked cards with their
// rent tables, or card tops only. Which one is decided by measuring.
import { PropertyColor, SET_SIZE, isSetComplete, type Card, type PropertySet } from "../../types/game";
import { compactHeight, stackLayout } from "../cards/size";
import { textWidth } from "../../utils/fit-text";
import { setCards } from "./rules";

export type Style = "big" | "compact";

export type Item =
  | { kind: "set"; key: string; set: PropertySet; height: number }
  | { kind: "bank"; key: "bank"; height: number };

export interface Note { card: Card; count: number; width: number }

export interface Plan {
  style: Style;
  /** Width of a card, and of the column it stands in. */
  card: number;
  column: number;
  gap: number;
  columns: Item[][];
  /** The bank runs along the bottom instead of standing in a column. */
  bankRow: boolean;
  notes: Note[];
  /** Finished sets are one card that lists its names. */
  fold: boolean;
  height: number;
  /** Nothing fits any more, so it scrolls. */
  overflow: boolean;
}

export interface Space {
  width: number;
  height: number;
  /** Room there may be for card tops, before anything is grouped or folded. */
  tall?: number;
  /** Card widths for the big style. */
  max: number;
  min: number;
  /** Prefer the bank in a column of its own. */
  bankAside?: boolean;
}

export const LABEL = 20;
export const TOP_LABEL = 17;
export const NOTE_H = 38;
export const NOTE_GAP = 4;
const GAP = 8;
/** A big house needs this much spare room before it opens up again. */
const SLACK = 1.09;

export const missingIn = (s: PropertySet) =>
  s.color === PropertyColor.Unassigned ? 0 : Math.max(0, SET_SIZE[s.color] - s.cards.length);

function notesOf(bank: Card[], group: boolean, nameOf: (c: Card) => string): Note[] {
  const sorted = [...bank].sort((a, b) => b.value - a.value);
  const out: Note[] = [];
  for (const card of sorted) {
    const money = card.type === "money";
    const same = group && out.find((n) => n.card.type === card.type && n.card.value === card.value && (money || nameOf(n.card) === nameOf(card)));
    if (same) { same.count++; same.width = money ? 62 : 118; } else out.push({ card, count: 1, width: money ? 36 : 98 });
  }
  return out;
}

function noteRows(notes: Note[], width: number, start: number): number {
  let rows = 1;
  let x = start;
  for (const n of notes) {
    if (x > 0 && x + n.width > width) { rows++; x = 0; }
    x += n.width + NOTE_GAP;
  }
  return rows;
}

/** How tall card tops alone would be, with nothing grouped or folded. */
export const topsHeight = (sets: PropertySet[], bank: Card[], width: number, nameOf: (c: Card) => string, bankLabel: string) =>
  planHoldings(sets.filter((s) => s.cards.length > 0), bank, { width, height: 0, tall: Infinity, max: 0, min: 1 }, "compact", nameOf, bankLabel).height;

/** Shares the items out so that no column is much longer than another. */
function pack(items: Item[], cols: number, gap: number, tallestFirst: boolean) {
  const columns: Item[][] = Array.from({ length: cols }, () => []);
  const heights = columns.map(() => 0);
  const order = tallestFirst ? [...items].sort((a, b) => b.height - a.height) : items;
  for (const item of order) {
    const at = heights.indexOf(Math.min(...heights));
    columns[at].push(item);
    heights[at] += item.height + gap;
  }
  return { columns, height: Math.max(0, ...heights) - (items.length ? gap : 0) };
}

export function planHoldings(sets: PropertySet[], bank: Card[], space: Space, was: Style, nameOf: (c: Card) => string, bankLabel: string): Plan {
  const { width, max, min, bankAside } = space;
  const keys = new Map<string, number>();
  const keyed = sets.map((set) => {
    const n = keys.get(set.color) ?? 0;
    keys.set(set.color, n + 1);
    return { set, key: `${set.color}${n}` };
  });
  const labelWidth = Math.ceil(textWidth(bankLabel, 15)) + 10;

  let height = space.height;
  const attempt = (style: Style, card: number, column: number, cols: number, group: boolean, fold: boolean): Plan => {
    const gap = style === "big" ? GAP : 5;
    const notes = notesOf(bank, group, nameOf);
    const items: Item[] = keyed.map(({ set, key }) => {
      const cards = setCards(set);
      const h = fold && isSetComplete(set)
        ? cards.length * 12 + 10 + TOP_LABEL
        : style === "big"
          ? stackLayout(cards, card, missingIn(set), nameOf).height + LABEL
          : cards.reduce((sum, c) => sum + compactHeight(nameOf(c), card) + 1, 0) + TOP_LABEL;
      return { kind: "set", key, set, height: h };
    });
    const bankBlock: Item = { kind: "bank", key: "bank", height: noteRows(notes, column, 0) * (NOTE_H + NOTE_GAP) + LABEL };
    const strip = noteRows(notes, width, labelWidth) * (NOTE_H + NOTE_GAP) + 2;
    // Card tops need every column, so then the bank always runs below.
    const options = (style === "big" ? [false, true] : [false]).flatMap((aside) => [false, true].map((tall) => {
      const p = pack(aside ? [...items, bankBlock] : items, cols, gap, tall);
      return { ...p, aside, height: p.height + (aside ? 0 : strip + (items.length ? 6 : 0)) };
    }));
    // The settled order stays unless another one is needed to fit.
    const liked = options.filter((o) => o.aside === !!bankAside);
    const best = liked.find((o) => o.height <= height) ?? options.find((o) => o.height <= height)
      ?? options.reduce((a, b) => (b.height < a.height ? b : a));
    return { style, card, column, gap, columns: best.columns, bankRow: !best.aside, notes, fold, height: best.height, overflow: best.height > height };
  };

  const big = (card: number) => {
    const column = Math.max(card + 4, 84);
    const cols = Math.max(1, Math.floor((width + GAP) / (column + GAP)));
    return attempt("big", card, column, cols, false, false);
  };
  const room = was === "big" ? 1 : SLACK;
  for (let card = max; card >= min; card -= 4) {
    const plan = big(card);
    if (!plan.overflow && plan.height * room <= height) return plan;
  }

  height = Math.max(height, space.tall ?? 0);
  const usual = Math.max(1, Math.min(Math.max(4, Math.floor((width + 5) / 125)), Math.floor((width + 5) / 81), Math.max(1, sets.length)));
  const tops = (cols: number, group: boolean, fold: boolean) => {
    const column = Math.min(130, Math.floor((width + 5) / cols) - 5);
    return attempt("compact", column, column, cols, group, fold);
  };
  // One narrower column more is better than hiding anything.
  const tight = (width + 5) / (usual + 1) >= 76 && usual < sets.length ? usual + 1 : usual;
  let plan = tops(usual, false, false);
  if (plan.overflow) plan = tops(usual, true, false);
  if (plan.overflow) plan = tops(tight, true, false);
  if (plan.overflow) plan = tops(tight, true, true);
  return plan;
}
