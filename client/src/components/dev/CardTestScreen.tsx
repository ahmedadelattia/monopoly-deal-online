import { GameCard, CardBack } from "../cards/GameCard";
import { PropertyColor, CardType } from "../../types/game";
import type { Card } from "../../types/game";

const NAMES_BY_COLOR: Record<string, string> = {
  brown: "Mediterranean Avenue",
  lightBlue: "Connecticut Avenue",
  pink: "St. Charles Place",
  orange: "Tennessee Avenue",
  red: "Illinois Avenue",
  yellow: "Atlantic Avenue",
  green: "Pacific Avenue",
  darkBlue: "Boardwalk",
  railroad: "Pennsylvania Railroad",
  utility: "Water Works",
};

const PROPERTY_VALUES: Record<string, number> = {
  brown: 1,
  lightBlue: 1,
  pink: 2,
  orange: 2,
  red: 3,
  yellow: 3,
  green: 4,
  darkBlue: 4,
  railroad: 2,
  utility: 2,
};

let n = 0;
const cid = () => `test-${++n}`;

function moneyCard(value: number): Card {
  return { id: cid(), type: CardType.Money, value };
}

function propertyCard(color: PropertyColor): Card {
  return {
    id: cid(),
    type: CardType.Property,
    value: PROPERTY_VALUES[color] ?? 1,
    name: NAMES_BY_COLOR[color],
    colors: [color],
  };
}

function wildcardCard(c1: PropertyColor, c2: PropertyColor): Card {
  return {
    id: cid(),
    type: CardType.PropertyWildcard,
    value: 2,
    colors: [c1, c2],
  };
}

const rainbowColors = [
  PropertyColor.Brown,
  PropertyColor.LightBlue,
  PropertyColor.Pink,
  PropertyColor.Orange,
  PropertyColor.Red,
  PropertyColor.Yellow,
  PropertyColor.Green,
  PropertyColor.DarkBlue,
  PropertyColor.Railroad,
  PropertyColor.Utility,
];

function rainbowWildcard(): Card {
  return {
    id: cid(),
    type: CardType.PropertyWildcard,
    value: 0,
    colors: rainbowColors,
  };
}

function actionCard(type: CardType, value: number): Card {
  return { id: cid(), type, value };
}

function rentDualCard(c1: PropertyColor, c2: PropertyColor): Card {
  return {
    id: cid(),
    type: CardType.RentDual,
    value: 1,
    colors: [c1, c2],
  };
}

function rentWildCard(): Card {
  return { id: cid(), type: CardType.RentWild, value: 3 };
}

const moneyCards = [1, 2, 3, 4, 5, 10].map(moneyCard);
const wildcards = [
  wildcardCard(PropertyColor.Brown, PropertyColor.LightBlue),
  wildcardCard(PropertyColor.Pink, PropertyColor.Orange),
  wildcardCard(PropertyColor.Red, PropertyColor.Yellow),
  wildcardCard(PropertyColor.Green, PropertyColor.DarkBlue),
  wildcardCard(PropertyColor.LightBlue, PropertyColor.Railroad),
  wildcardCard(PropertyColor.Utility, PropertyColor.Railroad),
];
const rainbow = [rainbowWildcard()];
const actionCards = [
  actionCard(CardType.PassGo, 1),
  actionCard(CardType.SlyDeal, 3),
  actionCard(CardType.ForceDeal, 3),
  actionCard(CardType.DealBreaker, 5),
  actionCard(CardType.DebtCollector, 3),
  actionCard(CardType.Birthday, 2),
  actionCard(CardType.JustSayNo, 4),
  actionCard(CardType.DoubleTheRent, 1),
  actionCard(CardType.House, 3),
  actionCard(CardType.Hotel, 4),
];
const rentCards = [
  rentDualCard(PropertyColor.Brown, PropertyColor.LightBlue),
  rentDualCard(PropertyColor.Pink, PropertyColor.Orange),
  rentDualCard(PropertyColor.Red, PropertyColor.Yellow),
  rentDualCard(PropertyColor.Green, PropertyColor.DarkBlue),
  rentDualCard(PropertyColor.Railroad, PropertyColor.Utility),
  rentWildCard(),
];

const ALL_PROPERTIES: [PropertyColor, string[]][] = [
  [PropertyColor.Brown, ["Baltic Avenue", "Mediterranean Avenue"]],
  [PropertyColor.LightBlue, ["Connecticut Avenue", "Oriental Avenue", "Vermont Avenue"]],
  [PropertyColor.Pink, ["St. Charles Place", "Virginia Avenue", "States Avenue"]],
  [PropertyColor.Orange, ["New York Avenue", "St. James Place", "Tennessee Avenue"]],
  [PropertyColor.Red, ["Illinois Avenue", "Indiana Avenue", "Kentucky Avenue"]],
  [PropertyColor.Yellow, ["Atlantic Avenue", "Marvin Gardens", "Ventnor Avenue"]],
  [PropertyColor.Green, ["North Carolina Avenue", "Pacific Avenue", "Pennsylvania Avenue"]],
  [PropertyColor.DarkBlue, ["Boardwalk", "Park Place"]],
  [PropertyColor.Railroad, ["B&O Railroad", "Pennsylvania Railroad", "Reading Railroad", "Short Line"]],
  [PropertyColor.Utility, ["Electric Company", "Water Works"]],
];

/** Every card in the deck, for checking artwork and names. `?w=` sets the
 *  width, so the smallest hand size can be checked too. */
export function CardTestScreen() {
  const width = Number(new URLSearchParams(window.location.search).get("w")) || 116;
  const row = (title: string, cards: Card[]) => (
    <section>
      <h2>{title}</h2>
      <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={width} />)}</div>
    </section>
  );
  return (
    <div className="cards-sheet felt-emerald">
      {row("Money", moneyCards)}
      {row("Rent", rentCards)}
      {row("Actions", actionCards)}
      {row("Wild properties", [...wildcards, ...rainbow])}
      {row("Properties", ALL_PROPERTIES.flatMap(([color, names]) => names.map((name) => ({ ...propertyCard(color), name }))))}
      <h2>Card back</h2>
      <CardBack width={width} />
    </div>
  );
}
