// Works out how to print a name so that it is always whole: words are never
// split or cut, the text shrinks first and is narrowed only as a last resort.
import { useSyncExternalStore } from "react";

export interface Fit {
  lines: string[];
  /** Font size in px. */
  size: number;
  /** Horizontal scale, 1 unless the smallest readable size is still too wide. */
  squeeze: number;
  /** Line height as a multiple of the size. */
  leading: number;
}

const UNIT = 100;
const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null = null;
let version = 0;
const watchers = new Set<() => void>();

const refresh = () => {
  widths.clear();
  version++;
  watchers.forEach((w) => w());
};
if (typeof document !== "undefined" && document.fonts) {
  document.fonts.ready.then(refresh);
  document.fonts.addEventListener("loadingdone", refresh);
}

/** Re-renders once the web fonts have replaced the fallback, so sizes are
 *  measured with the letters that are really shown. */
export function useFontVersion(): number {
  return useSyncExternalStore(
    (cb) => { watchers.add(cb); return () => { watchers.delete(cb); }; },
    () => version,
  );
}

const families = new Map<string, string>();
function family(token: string): string {
  const key = `${token}|${document.documentElement.lang}`;
  let found = families.get(key);
  if (!found) {
    found = getComputedStyle(document.documentElement).getPropertyValue(token).trim() || "sans-serif";
    // Custom properties keep var() resolved, so the list is ready to use.
    families.set(key, found);
  }
  return found;
}

function measure(text: string, token: string, weight: number): number {
  const font = `${weight} ${UNIT}px ${family(token)}`;
  const key = `${font}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    pen ??= document.createElement("canvas").getContext("2d");
    if (!pen) return text.length * UNIT * 0.6;
    pen.font = font;
    w = pen.measureText(text).width;
    widths.set(key, w);
  }
  return w;
}

/** Vowel signs above and below the line need more room than Latin. */
function leadingFor(text: string): number {
  if (/[\u0600-\u06ff]/.test(text)) return document.documentElement.lang === "ur" ? 1.75 : 1.35;
  if (/[\u0900-\u0dff]/.test(text)) return 1.22;
  if (/[\u1ea0-\u1eff]/.test(text)) return 1.14;
  return 1.02;
}

export interface FitOptions {
  /** Space available, in px. */
  width: number;
  height: number;
  /** Largest size to use, in px. */
  max: number;
  /** Below this the text is narrowed instead of shrunk further. */
  min?: number;
  maxLines?: number;
  /** CSS custom property holding the font family. */
  font?: string;
  weight?: number;
  /** Break a name rather than let it run from edge to edge. */
  airy?: boolean;
}

export function fitText(text: string, o: FitOptions): Fit {
  const { width, height, max, min = 9.5, maxLines = 3, font = "--font-card", weight = 700 } = o;
  const leading = leadingFor(text);
  // "Red / Yellow" may break after the slash, never before it.
  const source = text.trim().replace(/ \/ /g, "\u00a0/ ");
  // A hyphen or slash already in the name may end a line; nothing else may.
  const words = source.split(/[ \t\n]+/).flatMap((w) => w.split(/(?<=[-/–])(?=.)/)).filter(Boolean);
  const glue = words.map((_, i) => i > 0 && new RegExp(`${escape(words[i - 1])}${escape(words[i])}`).test(source));
  const join = (from: number, to: number) =>
    words.slice(from, to).reduce((s, w, i) => (i === 0 ? w : s + (glue[from + i] ? "" : " ") + w), "");
  const span = (from: number, to: number) => measure(join(from, to), font, weight);

  let best: Fit | null = null;
  let bestShown = 0;
  for (let k = 1; k <= Math.min(maxLines, words.length); k++) {
    const breaks = balance(words.length, k, span);
    const lines = breaks.map(([a, b]) => join(a, b));
    const widest = Math.max(1, ...breaks.map(([a, b]) => span(a, b)));
    const tall = height / (k * leading);
    const wide = ((o.airy && k === 1 && words.length > 1 ? width - 8 : width) * UNIT) / widest;
    let size = Math.min(max, tall, wide);
    let squeeze = 1;
    if (size < min) {
      size = Math.min(max, tall, Math.max(wide, Math.min(min, wide / 0.72)));
      squeeze = Math.min(1, wide / size);
    }
    // Narrowed letters read as somewhat smaller ones; fewer lines win ties.
    const shown = size * (0.35 + 0.65 * squeeze);
    if (!best || shown > bestShown * 1.04 || (squeeze === 1 && best.squeeze < 1)) {
      best = { lines, size, squeeze, leading };
      bestShown = shown;
    }
  }
  return best ?? { lines: [text], size: min, squeeze: 1, leading };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Splits n words into k lines so that the longest line is as short as possible. */
function balance(n: number, k: number, span: (a: number, b: number) => number): [number, number][] {
  if (k === 1) return [[0, n]];
  let best: [number, number][] = [[0, n]];
  let bestWidth = Infinity;
  for (let cut = 1; cut <= n - k + 1; cut++) {
    const rest = balance(n - cut, k - 1, (a, b) => span(a + cut, b + cut)).map(([a, b]) => [a + cut, b + cut] as [number, number]);
    const w = Math.max(span(0, cut), ...rest.map(([a, b]) => span(a, b)));
    if (w < bestWidth) { bestWidth = w; best = [[0, cut], ...rest]; }
  }
  return best;
}

/** Width of a line of text in px. */
export const textWidth = (text: string, size: number, font = "--font-ui", weight = 700) =>
  (measure(text, font, weight) * size) / UNIT;
