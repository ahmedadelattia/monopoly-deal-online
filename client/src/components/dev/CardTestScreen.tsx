import { PropertyColor, CardType, type Card, type PropertySet } from "../../types/game";
import { CardBack, GameCard } from "../cards/GameCard";
import { FitText } from "../cards/FitText";
import { SetStack } from "../game/Pile";
import { House } from "../town/House";
import { Van } from "../town/Van";
import { lookOf } from "../town/looks";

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

const moneyCards = [1, 2, 3, 4, 5, 10, 15].map(moneyCard);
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
  actionCard(CardType.ForcedDebt, 2),
  actionCard(CardType.GoAgain, 1),
  actionCard(CardType.Heist, 4),
  actionCard(CardType.MarketCrash, 4),
  actionCard(CardType.PassGoGoGo, 1),
  actionCard(CardType.Repossession, 5),
  actionCard(CardType.Shack, 3),
  actionCard(CardType.SuperSlyDeal, 3),
  actionCard(CardType.TaxCollector, 5),
  actionCard(CardType.ToughLuck, 5),
  actionCard(CardType.UnfairTrade, 4),
  actionCard(CardType.Yoink, 2),
];
const rentCards = [
  rentDualCard(PropertyColor.Brown, PropertyColor.LightBlue),
  rentDualCard(PropertyColor.Pink, PropertyColor.Orange),
  rentDualCard(PropertyColor.Red, PropertyColor.Yellow),
  rentDualCard(PropertyColor.Green, PropertyColor.DarkBlue),
  rentDualCard(PropertyColor.Railroad, PropertyColor.Utility),
  rentWildCard(),
  { id: cid(), type: CardType.DoubleRentDual, value: 1, colors: [PropertyColor.Red, PropertyColor.Yellow] },
  { id: cid(), type: CardType.DoubleRentWild, value: 3 },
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

const NAMES = ["Ben", "Cleo", "Dev", "Maximiliana Obermeier", "Bot 4", "Zoë"];

/** Every card in the deck and the pieces built from it, for checking artwork
 *  and names. `?w=` sets the card width; `?part=` shows one section. */
export function CardTestScreen() {
  const query = new URLSearchParams(window.location.search);
  const width = Number(query.get("w")) || 116;
  const part = query.get("part");
  const properties = ALL_PROPERTIES.flatMap(([color, names]) => names.map((name) => ({ ...propertyCard(color), name })));
  const row = (title: string, cards: Card[], form?: "full" | "strip" | "compact") => (
    <section>
      <h2>{title}</h2>
      <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={width} form={form} />)}</div>
    </section>
  );
  const everything = [...moneyCards, ...rentCards, ...actionCards, ...wildcards, ...rainbow, ...properties];
  const set = (color: PropertyColor, cards: Card[], more: Partial<PropertySet> = {}): PropertySet => ({ color, cards, house: null, hotel: null, ...more });
  const reds = properties.filter((c) => c.colors?.[0] === PropertyColor.Red);
  const rails = properties.filter((c) => c.colors?.[0] === PropertyColor.Railroad);
  const players = NAMES.map((name, id) => ({ id: String(id), name }));
  return (
    <div className="cards-sheet felt-emerald on-lot">
      {(!part || part === "full") && (
        <>
          {row("Money", moneyCards)}
          {row("Rent", rentCards)}
          {row("Actions", actionCards)}
          {row("Wild properties", [...wildcards, ...rainbow])}
          {row("Properties", properties)}
          <h2>Card back</h2>
          <CardBack width={width} />
        </>
      )}
      {part === "compact" && row("Tickets", everything, "compact")}
      {part === "town" && (
        <>
          <h2>Stacks</h2>
          <div className="card-row" style={{ gap: 18, alignItems: "flex-start" }}>
            <SetStack set={set(PropertyColor.Red, reds.slice(0, 1))} width={width} />
            <SetStack set={set(PropertyColor.Red, [reds[0], wildcards[2]])} width={width} />
            <SetStack set={set(PropertyColor.Red, reds, { house: actionCards[8], hotel: actionCards[9] })} width={width} />
            <SetStack set={set(PropertyColor.Railroad, [...rails.slice(0, 2), rainbow[0]])} width={width} />
          </div>
          <h2>Houses and vans</h2>
          <div className="card-row" style={{ background: "var(--sky)", padding: 12 }}>
            {players.map((p) => (
              <House key={p.id} look={lookOf(players, p.id)} style={{ width: 112 }}>
                <FitText font="--font-sign" width={96} height={40} max={28} min={12} maxLines={2}>{p.name}</FitText>
              </House>
            ))}
          </div>
          <div className="card-row" style={{ background: "var(--road)", padding: 12 }}>
            {players.map((p) => <Van key={p.id} name={p.name} color={lookOf(players, p.id).color} />)}
          </div>
        </>
      )}
    </div>
  );
}
