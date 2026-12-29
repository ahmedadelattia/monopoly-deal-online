import { useSyncExternalStore } from "react";

/**
 * Table arrangement, picked from width and height together.
 *
 * - `phone`: one opponent board at a time, chosen from tabs.
 * - `split`: short landscape screens. Opponents beside your side, not above.
 * - `wide`:  every opponent at once.
 * - `rail`:  wide, plus a side rail with the piles and the event log.
 */
export type LayoutMode = "phone" | "split" | "wide" | "rail";

export function pickLayout(w: number, h: number): LayoutMode {
  if (h < 560 && w > h) return "split";
  if (w < 700) return "phone";
  return w >= 1100 ? "rail" : "wide";
}

const subscribe = (notify: () => void) => {
  window.addEventListener("resize", notify);
  return () => window.removeEventListener("resize", notify);
};
const read = () => pickLayout(window.innerWidth, window.innerHeight);

export function useLayout(): LayoutMode {
  return useSyncExternalStore(subscribe, read);
}

const readShort = () => window.innerWidth < 700 && window.innerHeight < 620;

/** Small phones, where full set blocks would push the hand off screen. */
export function useSmallPhone(): boolean {
  return useSyncExternalStore(subscribe, readShort);
}
