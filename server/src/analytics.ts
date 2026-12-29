import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Self-hosted visit and game counts. No cookies and no stored IP addresses: a
 * visitor is a hash of address and browser with a salt that is thrown away at
 * the end of the day (UTC).
 */
type Counts = Record<string, number>;

interface Day {
  visits: number;
  visitors: number;
  referrers: Counts;
  countries: Counts;
  devices: Counts;
  games: Counts;
}

/** Counts for one five-minute slot: what the "past hour" style rows add up. */
interface Slot {
  visitors: number;
  visits: number;
  games: Counts;
}

interface Data {
  days: Record<string, Day>;
  slots?: Record<string, Slot>;
  today: { date: string; salt: string; seen: string[] };
}

const MAX_KEYS = 100;
const MAX_SEEN = 50_000;
const KEEP_DAYS = 400;
const SLOT_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

const emptyDay = (): Day => ({
  visits: 0,
  visitors: 0,
  referrers: {},
  countries: {},
  devices: {},
  games: {},
});

export class Analytics {
  private data: Data = { days: {}, today: { date: "", salt: "", seen: [] } };
  private seen = new Set<string>();
  private dirty = false;
  private timer: ReturnType<typeof setInterval>;

  constructor(private path: string, private now: () => number = Date.now) {
    try {
      this.data = JSON.parse(readFileSync(path, "utf8"));
      this.seen = new Set(this.data.today.seen);
    } catch {
      // First run, or an unreadable file: start counting from zero.
    }
    this.timer = setInterval(() => this.save(), 30_000);
    this.timer.unref?.();
  }

  visit(info: { ip: string; userAgent: string; referrer: string; country: string; host: string }) {
    if (/bot|crawl|spider|headless|preview/i.test(info.userAgent)) return;
    const day = this.day();
    day.visits++;
    const slot = this.slot();
    slot.visits++;
    const id = createHash("sha256")
      .update(`${this.data.today.salt}|${info.ip}|${info.userAgent}`)
      .digest("base64url")
      .slice(0, 16);
    if (!this.seen.has(id) && this.seen.size < MAX_SEEN) {
      this.seen.add(id);
      day.visitors++;
      slot.visitors++;
      bump(day.countries, /^[A-Z]{2}$/.test(info.country) ? info.country : "unknown");
      bump(day.devices, deviceOf(info.userAgent));
    }
    const from = hostOf(info.referrer);
    if (from && from !== info.host) bump(day.referrers, from);
    this.dirty = true;
  }

  game(event: string) {
    bump(this.day().games, event);
    bump(this.slot().games, event);
    this.dirty = true;
  }

  save() {
    if (!this.dirty) return;
    this.data.today.seen = [...this.seen];
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(`${this.path}.tmp`, JSON.stringify(this.data), { mode: 0o600 });
      renameSync(`${this.path}.tmp`, this.path);
      this.dirty = false;
    } catch (error) {
      console.error("Could not save analytics:", error);
    }
  }

  /** The stats page: newest day first, then totals over the last 30 days. */
  report(): string {
    const days = Object.entries(this.data.days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 30);
    const total = (pick: (day: Day) => Counts) => {
      const sum: Counts = {};
      for (const [, day] of days) {
        for (const [key, n] of Object.entries(pick(day))) sum[key] = (sum[key] ?? 0) + n;
      }
      return Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 25);
    };
    const table = (title: string, head: string[], rows: (string | number)[][]) =>
      `<h2>${title}</h2><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${
        rows.map((r) => `<tr>${r.map((v) => `<td>${escapeHtml(String(v))}</td>`).join("")}</tr>`).join("") ||
        `<tr><td colspan="${head.length}">Nothing yet</td></tr>`
      }</table>`;
    const sumOf = (counts: Counts, prefix: string) =>
      Object.entries(counts).reduce((n, [key, v]) => (key.startsWith(prefix) ? n + v : n), 0);

    const row = (label: string, parts: Slot[]) => {
      const count = (pick: (part: Slot) => number) => parts.reduce((n, part) => n + pick(part), 0);
      return [
        label,
        count((p) => p.visitors),
        count((p) => p.visits),
        count((p) => sumOf(p.games, "created")),
        count((p) => sumOf(p.games, "started")),
        count((p) => sumOf(p.games, "finished")),
      ];
    };
    const since = (ms: number) =>
      Object.entries(this.data.slots ?? {})
        .filter(([start]) => Number(start) > this.now() - ms - SLOT_MS)
        .map(([, slot]) => slot);
    const lastDays = (n: number) => {
      const first = new Date(this.now() - (n - 1) * 24 * HOUR_MS).toISOString().slice(0, 10);
      return Object.entries(this.data.days).filter(([date]) => date >= first).map(([, day]) => day);
    };
    const heads = ["Visitors", "Visits", "Games created", "Started", "Finished"];

    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Stats</title>
<style>body{font:15px system-ui;max-width:640px;margin:0 auto;padding:16px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 8px;text-align:left}</style>
<h1>Stats</h1><p>Dates in UTC. A visitor is counted once a day.</p>
${table("Recently", ["When", ...heads], [
  row("Past hour", since(HOUR_MS)),
  row("Past 24 hours", since(24 * HOUR_MS)),
  row("Past 7 days", lastDays(7)),
  row("Past 30 days", lastDays(30)),
])}
<p>The hour and 24-hour rows only include activity since 29 December 2026, when timing began.</p>
${table("By day", ["Date", ...heads], days.map(([date, d]) => [date, d.visitors, d.visits, sumOf(d.games, "created"), sumOf(d.games, "started"), sumOf(d.games, "finished")]))}
${table("Games by mode", ["Event", "Count"], total((d) => d.games))}
${table("Where visitors came from", ["Site", "Visits"], total((d) => d.referrers))}
${table("Countries", ["Country", "Visitors"], total((d) => d.countries))}
${table("Devices", ["Device", "Visitors"], total((d) => d.devices))}`;
  }

  destroy() {
    clearInterval(this.timer);
    this.save();
  }

  private slot(): Slot {
    const slots = (this.data.slots ??= {});
    const start = String(Math.floor(this.now() / SLOT_MS) * SLOT_MS);
    if (!slots[start]) {
      // Anything older than a day is only ever read from the daily counts.
      for (const old of Object.keys(slots)) {
        if (Number(old) < this.now() - 25 * HOUR_MS) delete slots[old];
      }
    }
    return (slots[start] ??= { visitors: 0, visits: 0, games: {} });
  }

  private day(): Day {
    const date = new Date(this.now()).toISOString().slice(0, 10);
    if (this.data.today.date !== date) {
      this.data.today = { date, salt: randomBytes(24).toString("base64url"), seen: [] };
      this.seen = new Set();
      for (const old of Object.keys(this.data.days).sort().slice(0, -KEEP_DAYS)) {
        delete this.data.days[old];
      }
    }
    return (this.data.days[date] ??= emptyDay());
  }
}

/** Referrers come from the client, so the number of distinct keys is capped. */
function bump(counts: Counts, key: string) {
  const name = key in counts || Object.keys(counts).length < MAX_KEYS ? key : "other";
  counts[name] = (Object.hasOwn(counts, name) ? counts[name]! : 0) + 1;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").slice(0, 80);
  } catch {
    return "";
  }
}

function deviceOf(userAgent: string): string {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return "tablet";
  return /Mobi|iPhone|Android/i.test(userAgent) ? "phone" : "computer";
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
