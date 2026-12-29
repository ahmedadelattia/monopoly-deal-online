import { useState } from "react";
import { bankTotal, type Card, type PropertySet } from "../types/game";
import { useCardText } from "../utils/card-text";
import { useFontVersion } from "../utils/fit-text";
import { planHoldings, type Plan, type Space, type Style } from "../components/game/holdings";

/** Decides between big and compact by measuring, and remembers the last
 *  answer so that one card more or less never makes a house flicker. */
export function useHoldings(sets: PropertySet[], bank: Card[], space: Space): Plan {
  const text = useCardText();
  useFontVersion();
  const [was, setWas] = useState<Style>("big");
  const plan = planHoldings(sets.filter((s) => s.cards.length > 0), bank, space, was, text.name, `${text.t.common.bank} ${bankTotal({ bank })}M`);
  if (plan.style !== was) setWas(plan.style);
  return plan;
}
