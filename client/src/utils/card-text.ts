import {
  CardType,
  PropertyColor,
  getCardTypeLabel,
  getPropertyColorLabel,
  getPropertyName,
  isRainbowWildcard as isRainbow,
  isNoMercy,
  type Card,
  type GameSettings,
} from "../types/game";
import { useI18n, type NoMercyCard, type Translations } from "../i18n";
import { fmt, capitalize } from "../i18n/format";
import { useGameStore } from "../hooks/useGameStore";

export { isRainbow };
export const isProperty = (card: Card) =>
  card.type === CardType.Property || card.type === CardType.PropertyWildcard;
/** Rent that already counts double. Only in No Mercy. */
export const isDoubleRent = (card: Card) =>
  card.type === CardType.DoubleRentDual || card.type === CardType.DoubleRentWild;
export const isRent = (card: Card) =>
  card.type === CardType.RentDual || card.type === CardType.RentWild || isDoubleRent(card);
/** Rent for the two colours printed on the card, and not for any. */
export const isDual = (card: Card) =>
  card.type === CardType.RentDual || card.type === CardType.DoubleRentDual;

/** Every name and sentence about a card, in the current language and theme. */
export function cardText(t: Translations, soc: boolean) {
  const color = (c: PropertyColor) => getPropertyColorLabel(t, c, soc);
  const type = (c: CardType) => getCardTypeLabel(t, c, soc);
  const colors = (card: Card) => (card.colors ?? []).map(color).join(" / ");
  const words = {
    property: soc ? t.socialist.property : t.cardTypes.property.toLowerCase(),
    properties: soc ? t.socialist.properties : t.common.properties.toLowerCase(),
    action: soc ? t.socialist.action : t.cardFaces.action.toLowerCase(),
    rent: soc ? t.socialist.rent : t.actions.rent.toLowerCase(),
    rents: soc ? t.socialist.rents : t.actions.rent.toLowerCase(),
    player: soc ? t.socialist.player : t.common.player,
    players: soc ? t.socialist.players : t.common.players,
    bank: soc ? t.socialist.bank : t.common.bank.toLowerCase(),
    steal: soc ? t.socialist.steal : t.common.steal,
    house: type(CardType.House),
    hotel: type(CardType.Hotel),
  };
  const vars = {
    ...words,
    Property: capitalize(words.property),
    Properties: capitalize(words.properties),
    Steal: capitalize(words.steal),
    Player: capitalize(words.player),
  };
  const rule = (s: string) => fmt(s, vars).replace(/<\/?b>/g, "");

  /** The full name printed on the card. */
  const name = (card: Card): string => {
    if (card.type === CardType.Money) return `${card.value}M`;
    if (card.type === CardType.Property) return getPropertyName(card.name ?? colors(card), soc);
    if (card.type === CardType.PropertyWildcard) {
      return isRainbow(card) ? type(card.type) : colors(card);
    }
    if (isDual(card)) return `${type(card.type)}: ${colors(card)}`;
    return type(card.type);
  };

  const describe = (card: Card, settings?: GameSettings): string => {
    const b = t.rulesBody;
    if (settings && isNoMercy(settings) && card.type === CardType.RentWild) return t.modes.descRentAll;
    switch (card.type) {
      case CardType.Money: return t.table.descMoney;
      case CardType.Property:
        return fmt(t.table.descProperty, { color: color(card.colors?.[0] ?? PropertyColor.Brown) });
      case CardType.PropertyWildcard:
        return isRainbow(card) ? rule(`${b.wildMulti} ${b.wildNoValue}`) : t.table.descWild;
      case CardType.RentDual: return t.table.descRent;
      case CardType.RentWild: return t.table.descRentWild;
      case CardType.PassGo: return rule(b.cardPassGo);
      case CardType.SlyDeal: return rule(b.cardSlyDeal);
      case CardType.ForceDeal: return rule(b.cardForceDeal);
      case CardType.DealBreaker: return rule(b.cardDealBreaker);
      case CardType.DebtCollector: return rule(b.cardDebtCollector);
      case CardType.Birthday: return rule(b.cardBirthday);
      case CardType.JustSayNo: return rule(b.cardJustSayNo);
      case CardType.DoubleTheRent: return rule(b.cardDoubleRent);
      case CardType.House: return t.table.descHouse;
      case CardType.Hotel: return t.table.descHotel;
      default: return t.modes.desc[card.type as NoMercyCard] ?? "";
    }
  };

  /** One line for the card face. */
  const face = (card: Card): string => {
    const f = t.cardFaces;
    const s = t.socialist.cardFaces;
    switch (card.type) {
      case CardType.PassGo: return f.drawTwo;
      case CardType.SlyDeal: return soc ? s.stealOneProperty : f.stealOneProperty;
      case CardType.ForceDeal: return f.swapProperties;
      case CardType.DealBreaker: return soc ? s.stealFullSet : f.stealFullSet;
      case CardType.Birthday: return soc ? s.everyonePays : f.everyonePays;
      case CardType.DebtCollector: return f.payFive;
      case CardType.JustSayNo: return soc ? s.blockAction : f.blockAction;
      case CardType.House: return "+3M";
      case CardType.Hotel: return "+4M";
      case CardType.DoubleTheRent: return "×2";
      default: return t.modes.faces[card.type as NoMercyCard] ?? "";
    }
  };
  return { t, soc, color, type, colors, words, vars, rule, name, describe, face };
}

export type CardText = ReturnType<typeof cardText>;

export function useCardText(): CardText {
  const t = useI18n((s) => s.t);
  const soc = useGameStore((s) => s.useSocialistTheme);
  return cardText(t, soc);
}
