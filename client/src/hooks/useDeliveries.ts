import { useEffect, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";
import type { ClientGameState } from "../types/game";
import { DeliveryQueue } from "../utils/deliveries";

/** The delivery to show now, if any. `hold` keeps new ones back while this
 *  player owes an answer; they are played, merged, right afterwards. */
export function useDeliveries(state: ClientGameState, hold: boolean) {
  const still = !!useReducedMotion();
  const [queue] = useState(() => new DeliveryQueue(still ? 500 : 0));
  useEffect(() => () => queue.stop(), [queue]);
  useEffect(() => queue.hold(hold), [queue, hold]);
  useEffect(() => {
    queue.push(state.id, state.events ?? [], state.serverNow ?? state.lastActivityAt);
  }, [queue, state]);
  return useSyncExternalStore(queue.subscribe, queue.current);
}
