import { bankTotal, type Card, type PropertySet } from "../types/game";
import { useCardText } from "../utils/card-text";
import { useFontVersion } from "../utils/fit-text";
import { planHoldings, type Plan, type Space } from "../components/game/holdings";

/** Decides between big and compact by measuring. The space never depends on
 *  the answer, so it cannot flicker between the two. */
export function useHoldings(sets: PropertySet[], bank: Card[], space: Space): Plan {
  const text = useCardText();
  useFontVersion();
  return planHoldings(sets.filter((s) => s.cards.length > 0), bank, space, text.name, `${text.t.common.bank} ${bankTotal({ bank })}M`);
}
