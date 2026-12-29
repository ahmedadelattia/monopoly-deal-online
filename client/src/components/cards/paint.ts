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
};

export const MONEY_GROUND: Record<number, string> = {
  1: "#f3ecc4", 2: "#f0c3a7", 3: "#cfe5b4", 4: "#b7d4ec", 5: "#cdb6e2", 10: "#f0cb62",
};

export const ALL_COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);
