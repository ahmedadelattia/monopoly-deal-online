import { CardType, PropertyColor } from "../../types/game";

export const CARD_INK = "#141414";

export const ACTION_GROUND: Partial<Record<CardType, string>> = {
  [CardType.PassGo]: "#f3dfae",
  [CardType.SlyDeal]: "#cfe6c4",
  [CardType.ForceDeal]: "#f6cfa8",
  [CardType.DealBreaker]: "#d9cdee",
  [CardType.DebtCollector]: "#e2ddd0",
  [CardType.Birthday]: "#f8cadb",
  [CardType.JustSayNo]: "#bfe0f2",
  [CardType.DoubleTheRent]: "#f7e79a",
  [CardType.House]: "#c8e3d2",
  [CardType.Hotel]: "#f3c0b4",
  [CardType.RentDual]: "#f4f1e6",
  [CardType.RentWild]: "#f4f1e6",
  [CardType.PropertyWildcard]: "#ffffff",
  [CardType.DoubleRentDual]: "#f7e79a",
  [CardType.DoubleRentWild]: "#f7e79a",
  [CardType.ForcedDebt]: "#f3b9a4",
  [CardType.GoAgain]: "#bfe3cd",
  [CardType.Heist]: "#c9cede",
  [CardType.MarketCrash]: "#f0c3cf",
  [CardType.PassGoGoGo]: "#f3dfae",
  [CardType.Repossession]: "#e5cba9",
  [CardType.Shack]: "#d5dfae",
  [CardType.SuperSlyDeal]: "#cfe6c4",
  [CardType.TaxCollector]: "#d9d3c2",
  [CardType.ToughLuck]: "#d5cbea",
  [CardType.UnfairTrade]: "#bfe0f2",
  [CardType.Yoink]: "#f9cf7f",
};

/** Cards with a small drawing above their name. */
const PICTURED = [
  CardType.ForcedDebt, CardType.GoAgain, CardType.Heist, CardType.MarketCrash, CardType.PassGoGoGo, CardType.Repossession,
  CardType.Shack, CardType.SuperSlyDeal, CardType.TaxCollector, CardType.ToughLuck, CardType.UnfairTrade, CardType.Yoink,
] as const;
export type Pictured = (typeof PICTURED)[number];
export const isPictured = (type: CardType): type is Pictured => (PICTURED as readonly CardType[]).includes(type);

export const MONEY_GROUND: Record<number, string> = {
  1: "#f3ecc4", 2: "#f0c3a7", 3: "#cfe5b4", 4: "#b7d4ec", 5: "#cdb6e2", 10: "#f0cb62", 15: "#eba69b",
};

export const ALL_COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);
