/**
 * How the table is arranged, from its own width and height.
 *
 * - `stack`: the houses, the road, my lot and my hand from top to bottom.
 * - `side`:  wide screens. The houses on one side, the rest on the other.
 */
export type LayoutMode = "stack" | "side";

export const pickLayout = (w: number, h: number): LayoutMode => (w >= 540 && w > h * 1.12 ? "side" : "stack");
