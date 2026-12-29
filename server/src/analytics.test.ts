import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Analytics } from "./analytics.ts";

const phone = { ip: "203.0.113.7", userAgent: "iPhone Mobile", country: "EG", host: "monopolydealonline.com" };

test("counts a returning visitor once, ignores bots, and stores no address", () => {
  const path = join(mkdtempSync(join(tmpdir(), "stats-")), "analytics.json");
  const stats = new Analytics(path);
  stats.visit({ ...phone, referrer: "https://www.google.com/search?q=x" });
  stats.visit({ ...phone, referrer: "https://monopolydealonline.com/" });
  stats.visit({ ...phone, userAgent: "Googlebot", referrer: "" });
  stats.visit({ ...phone, ip: "203.0.113.8", referrer: "https://<script>/" });
  stats.game("started noMercy");
  stats.destroy();

  const saved = readFileSync(path, "utf8");
  const day = Object.values(JSON.parse(saved).days)[0] as any;
  expect(day.visits).toBe(3);
  expect(day.visitors).toBe(2);
  expect(day.referrers["google.com"]).toBe(1);
  expect(day.games["started noMercy"]).toBe(1);
  expect(saved).not.toContain("203.0.113");
  expect(new Analytics(path).report()).not.toContain("<script>");
});

test("past hour and past 24 hours only add up what is recent enough", () => {
  let now = Date.UTC(2027, 0, 10, 12);
  const stats = new Analytics(join(mkdtempSync(join(tmpdir(), "stats-")), "a.json"), () => now);
  const created = (label: string) =>
    Number(stats.report().split(`<td>${label}</td>`)[1]!.match(/(?:<td>\d+<\/td>){3}/)![0].match(/\d+/g)![2]);
  stats.game("created");
  now += 2 * 60 * 60_000;
  stats.game("created");
  expect(created("Past hour")).toBe(1);
  expect(created("Past 24 hours")).toBe(2);
  now += 48 * 60 * 60_000;
  expect(created("Past 24 hours")).toBe(0);
  expect(created("Past 7 days")).toBe(2);
  stats.destroy();
});
