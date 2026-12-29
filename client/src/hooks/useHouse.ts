import { useSyncExternalStore } from "react";
import type { HouseView } from "../utils/house-view";

/** The place of the house in front. */
export const useHouse = (view: HouseView) => useSyncExternalStore(view.subscribe, view.current);
