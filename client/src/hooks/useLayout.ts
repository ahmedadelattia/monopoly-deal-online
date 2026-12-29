/**
 * How the table is arranged, from its own width and height.
 *
 * - `stack`: the houses, the road, my lot and my hand from top to bottom.
 * - `side`:  one house on one side, the rest on the other. For phones on
 *            their side, and for a single opponent.
 * - `wide`:  the houses in a row across the top, and below the road my lot
 *            and my hand beside each other.
 */
export type LayoutMode = "stack" | "side" | "wide";

/** Phones, in either position, keep one house at a time and a row of names. */
export const isPhone = (w: number, h: number) => w < 690 || h < 600;

export const pickLayout = (w: number, h: number, opponents: number): LayoutMode =>
  w < 540 || w <= h * 1.12 ? "stack" : isPhone(w, h) || opponents < 2 ? "side" : "wide";
