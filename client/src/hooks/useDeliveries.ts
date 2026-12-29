import { useEffect, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";
import type { ClientGameState } from "../types/game";
import { DeliveryQueue, receiptOf } from "../utils/deliveries";

/** The delivery to show now, if any, and after a charge to several people what
 *  it came to. `hold` keeps new ones back while this player owes an answer;
 *  they are played, merged, right afterwards. */
export function useDeliveries(state: ClientGameState, hold: boolean, playerId: string) {
  const still = !!useReducedMotion();
  const [queue] = useState(() => new DeliveryQueue(still ? 500 : 0));
  useEffect(() => () => queue.stop(), [queue]);
  useEffect(() => {
    const receipt = receiptOf(state);
    queue.push(state.id, state.events ?? [], state.serverNow ?? state.lastActivityAt, receipt, receipt?.toId === playerId && state.turn?.playerId === playerId);
  }, [queue, state, playerId]);
  // After the push: my own answer has to be in the queue before it is let go,
  // or the others' payments leave without it and the total is short.
  useEffect(() => queue.hold(hold), [queue, hold]);
  const delivery = useSyncExternalStore(queue.subscribe, queue.current);
  const receipt = useSyncExternalStore(queue.subscribe, queue.receipt);
  // Only whoever collected puts it away with a tap.
  const mine = receipt?.toId === playerId;
  useEffect(() => {
    if (!mine) return;
    const tapped = () => queue.tapped();
    window.addEventListener("click", tapped);
    return () => window.removeEventListener("click", tapped);
  }, [queue, mine]);
  return { delivery, receipt };
}
