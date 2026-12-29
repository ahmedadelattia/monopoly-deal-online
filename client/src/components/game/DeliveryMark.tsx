import type { Delivery } from "../../utils/deliveries";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { FitText } from "../cards/FitText";

/** What this player pays, gets or loses right now, in words. */
export function DeliveryMark({ delivery, playerId, width = 110 }: { delivery: Delivery | null; playerId: string; width?: number }) {
  const { t } = useCardText();
  const x = t.table;
  const m = t.modes;
  const named = delivery?.parcels.find((p) => p.playerId === playerId);
  const round = delivery?.kind === "gaveAway";
  const sends = round ? delivery.fromId === playerId : named;
  const gets = (round ? !!named : delivery?.toId === playerId) && delivery && delivery.kind !== "justSayNo" && delivery.kind !== "nothing";
  if (!delivery || delivery.kind === "justSayNo" || delivery.kind === "nothing" || (!sends && !gets)) return null;
  const count = (round && gets ? [named!] : delivery.parcels).reduce((n, p) => n + p.cards.length + (p.hidden ?? 0), 0);
  const mine = gets || round ? count : (named?.cards.length ?? 0) + (named?.hidden ?? 0);
  if (delivery.kind === "toughLuck" && !mine) return null;
  const cards = delivery.kind === "debtRepaid" || delivery.kind === "heist" || delivery.kind === "marketCrash" || delivery.kind === "superSlyDeal" || delivery.kind === "toughLuck" || round;
  const says = delivery.kind === "forceDeal" || delivery.kind === "unfairTrade" ? x.swapped
    : delivery.kind === "debtTaken" ? (gets ? m.gotChip : m.lostChip)
    : cards ? (mine === 1 ? (gets ? x.gotCard : x.lostCard) : fmt(gets ? m.gotN : m.lostN, { n: mine }))
    : delivery.kind === "slyDeal" ? (gets ? x.gotCard : x.lostCard)
      : delivery.kind === "dealBreaker" ? (gets ? x.gotSet : x.lostSet)
        : gets ? fmt(x.got, { n: delivery.parcels.reduce((n, p) => n + p.amount, 0) }) : fmt(x.paid, { n: named?.amount ?? 0 });
  return (
    <span className={`house-moves${gets ? " in" : ""}`}>
      <FitText font="--font-ui" weight={700} width={width} height={24} max={15} min={9} maxLines={2}>{says}</FitText>
    </span>
  );
}
