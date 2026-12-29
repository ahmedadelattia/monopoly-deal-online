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
