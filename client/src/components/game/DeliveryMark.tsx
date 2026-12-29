import type { Delivery } from "../../utils/deliveries";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { FitText } from "../cards/FitText";

/** What this player pays, gets or loses right now, in words. */
export function DeliveryMark({ delivery, playerId, width = 110 }: { delivery: Delivery | null; playerId: string; width?: number }) {
  const { t } = useCardText();
  const x = t.table;
  const sends = delivery?.parcels.find((p) => p.playerId === playerId);
  const gets = delivery?.toId === playerId && delivery.kind !== "justSayNo" && delivery.kind !== "nothing";
  if (!delivery || delivery.kind === "justSayNo" || delivery.kind === "nothing" || (!sends && !gets)) return null;
  const says = delivery.kind === "forceDeal" ? x.swapped
    : delivery.kind === "slyDeal" ? (gets ? x.gotCard : x.lostCard)
      : delivery.kind === "dealBreaker" ? (gets ? x.gotSet : x.lostSet)
        : gets ? fmt(x.got, { n: delivery.parcels.reduce((n, p) => n + p.amount, 0) }) : fmt(x.paid, { n: sends?.amount ?? 0 });
  return (
    <span className={`house-moves${gets ? " in" : ""}`}>
      <FitText font="--font-ui" weight={700} width={width} height={24} max={15} min={9} maxLines={2}>{says}</FitText>
    </span>
  );
}
