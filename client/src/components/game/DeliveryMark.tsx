import { ArrowDown, ArrowUp } from "lucide-react";
import type { Delivery } from "../../utils/deliveries";

/** What is leaving or reaching this player right now. */
export function DeliveryMark({ delivery, playerId }: { delivery: Delivery | null; playerId: string }) {
  const sends = delivery?.parcels.find((x) => x.playerId === playerId);
  const gets = delivery?.toId === playerId && delivery.kind !== "justSayNo" && delivery.kind !== "nothing";
  if (!delivery || (!sends && !gets)) return null;
  const moved = delivery.parcels.reduce((k, x) => k + x.cards.length, 0);
  const amount = gets ? delivery.parcels.reduce((n, x) => n + x.amount, 0) : (sends?.amount ?? 0);
  return (
    <span className={`house-moves${gets ? " in" : ""}`} dir="ltr">
      {gets ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}
      {amount ? `${amount}M` : Array.from({ length: Math.min(4, sends?.cards.length || moved) }, (_, k) => <i key={k} />)}
    </span>
  );
}
