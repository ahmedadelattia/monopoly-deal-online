// Works out how a player's sets and bank are laid out in the space there is.
// There are two styles and nothing in between: whole stacked cards with their
// rent tables, or card tops only. Which one is decided by measuring.
import { PropertyColor, SET_SIZE, isSetComplete, type Card, type PropertySet } from "../../types/game";
import { NAME_MIN, compactHeight, isSnug, snugRoom, stackLayout } from "../cards/size";
import { fitText, textWidth } from "../../utils/fit-text";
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
  /** Size of the bank, so that it belongs to the cards beside it. */
  scale: number;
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
  /** Take the lowest arrangement there is. */
  low?: boolean;
}

/** The smallest whole card on the table. */
export const MIN_CARD = 70;

/** Height of the words below a stack of whole cards. */
export const labelHeight = (card: number) => (isSnug(card) ? 18 : card > 160 ? 25 : 20);
const BANK_LABEL = 20;
export const TOP_LABEL = 17;
export const NOTE_H = 38;
export const NOTE_GAP = 4;
/** Room kept between cards at least. */
const GAP = 5;
/** Below this width a card needs names that still fit at a readable size. */
const WIDE_ENOUGH = 80;

export const missingIn = (s: PropertySet) =>
  s.color === PropertyColor.Unassigned ? 0 : Math.max(0, SET_SIZE[s.color] - s.cards.length);

function notesOf(bank: Card[], group: boolean, nameOf: (c: Card) => string, scale: number, most: number): Note[] {
  const sorted = [...bank].sort((a, b) => b.value - a.value);
  const out: Note[] = [];
  for (const card of sorted) {
    const money = card.type === "money";
    const same = group && out.find((n) => n.card.type === card.type && n.card.value === card.value && (money || nameOf(n.card) === nameOf(card)));
    if (same) { same.count++; same.width = money ? 62 : 98; } else out.push({ card, count: 1, width: money ? 36 : 98 });
  }
  return out.map((n) => ({ ...n, width: Math.min(most, Math.round(n.width * scale)) }));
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

/** The least height in which every set still stands as whole cards. */
export const wholeHeight = (sets: PropertySet[], bank: Card[], width: number, nameOf: (c: Card) => string, bankLabel: string) => {
  const mine = sets.filter((s) => s.cards.length > 0);
  // The smallest card is not always the lowest: wider ones may need fewer rows.
  return Math.min(...[MIN_CARD, 74, WIDE_ENOUGH, 88].map((card) => {
    const plan = planHoldings(mine, bank, { width, height: Infinity, max: card, min: card, low: true }, nameOf, bankLabel);
    return plan.style === "big" ? plan.height : Infinity;
  }));
};

/** The least height in which everything can be read without scrolling. */
export const foldedHeight = (sets: PropertySet[], bank: Card[], width: number, nameOf: (c: Card) => string, bankLabel: string) =>
  planHoldings(sets.filter((s) => s.cards.length > 0), bank, { width, height: 0, max: 0, min: 1 }, nameOf, bankLabel).height;

/** How tall card tops alone would be, with nothing grouped or folded. */
export const topsHeight = (sets: PropertySet[], bank: Card[], width: number, nameOf: (c: Card) => string, bankLabel: string) =>
  planHoldings(sets.filter((s) => s.cards.length > 0), bank, { width, height: 0, tall: Infinity, max: 0, min: 1 }, nameOf, bankLabel).height;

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

export function planHoldings(sets: PropertySet[], bank: Card[], space: Space, nameOf: (c: Card) => string, bankLabel: string): Plan {
  const { width, max, min, bankAside } = space;
  const keys = new Map<string, number>();
  const keyed = sets.map((set) => {
    const n = keys.get(set.color) ?? 0;
    keys.set(set.color, n + 1);
    return { set, key: `${set.color}${n}` };
  });
  const labelWidth = (scale: number) => Math.ceil(textWidth(bankLabel, 15 * Math.min(scale, 1.3))) + 10;

  let height = space.height;
  const attempt = (style: Style, card: number, column: number, cols: number, group: boolean, fold: boolean): Plan => {
    const gap = style === "big" ? 8 : 5;
    const scale = style === "big" ? Math.min(1.8, Math.max(1, card / 105)) : 1;
    const noteRow = Math.round(NOTE_H * scale) + NOTE_GAP;
    const notes = notesOf(bank, group, nameOf, scale, Math.max(column, 80));
    const items: Item[] = keyed.map(({ set, key }) => {
      const cards = setCards(set);
      const h = fold && isSetComplete(set)
        ? cards.length * 12 + 10 + TOP_LABEL
        : style === "big"
          ? stackLayout(cards, card, missingIn(set), nameOf).height + labelHeight(card)
          : cards.reduce((sum, c) => sum + compactHeight(nameOf(c), card) + 1, 0) + TOP_LABEL;
      return { kind: "set", key, set, height: h };
    });
    const bankBlock: Item = { kind: "bank", key: "bank", height: noteRows(notes, column, 0) * noteRow + Math.round(BANK_LABEL * Math.min(scale, 1.3)) };
    const strip = noteRows(notes, width, labelWidth(scale)) * noteRow + 2;
    // Card tops need every column, so then the bank always runs below.
    const options = (style === "big" ? [false, true] : [false]).flatMap((aside) => [false, true].map((tall) => {
      const p = pack(aside ? [...items, bankBlock] : items, cols, gap, tall);
      return { ...p, aside, height: p.height + (aside ? 0 : strip + (items.length ? 6 : 0)) };
    }));
    // The settled order stays unless another one is needed to fit.
    const liked = options.filter((o) => o.aside === !!bankAside);
    const best = space.low ? options.reduce((a, b) => (b.height < a.height ? b : a)) : liked.find((o) => o.height <= height) ?? options.find((o) => o.height <= height)
      ?? options.reduce((a, b) => (b.height < a.height ? b : a));
    return { style, card, column, gap, columns: best.columns, bankRow: !best.aside, notes, scale, fold, height: best.height, overflow: best.height > height };
  };

  const big = (card: number) => {
    const cols = Math.max(1, Math.floor((width + GAP) / (card + GAP)));
    // Words below a stack may use the free space beside it.
    const column = Math.min(card + 24, Math.floor((width + GAP) / Math.min(cols, Math.max(1, sets.length + 1))) - GAP);
    return attempt("big", card, column, cols, false, false);
  };
  const readable = (card: number) => card >= WIDE_ENOUGH || sets.every((s) => s.cards.every((c) =>
    fitText(nameOf(c), { width: snugRoom(card), height: 60, max: NAME_MIN, min: 1, maxLines: 2 }).size >= NAME_MIN));
  for (let card = max; card >= min; card -= card > 100 ? 4 : 2) {
    if (!readable(card)) break;
    const plan = big(card);
    if (!plan.overflow && plan.height <= height) return plan;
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
