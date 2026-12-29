// Words for the game modes and for No Mercy. They have files of their own, one
// per language, beside the ones for the rest of the game.

/** Cards that only No Mercy has. */
export type NoMercyCard =
  | "doubleRentDual" | "doubleRentWild" | "forcedDebt" | "goAgain" | "heist" | "marketCrash" | "passGoGoGo"
  | "repossession" | "shack" | "superSlyDeal" | "taxCollector" | "toughLuck" | "unfairTrade" | "yoink";

export interface ModeText {
  cards: Record<NoMercyCard, string>;
  /** Co-Opoly renames these too. */
  socialistCards: Record<NoMercyCard, string>;
  /** One line on the card itself. */
  faces: Record<NoMercyCard, string>;
  /** What playing the card does. */
  desc: Record<NoMercyCard, string>;
  /** Any Rent card in No Mercy: everybody pays. */
  descRentAll: string;

  /** One line per button in the lobby. */
  about: Record<"house" | "shobita" | "blitz" | "crazy" | "noMercy" | "custom", string>;
  fixedTitle: string;
  fixedWhy: string;
  tooMany: string;

  /** How a charge was made up. {sum} is like "Rent 4M + Shack 5M". */
  sumPlain: string;
  sumDoubled: string;
  sumTwice: string;

  oneToWin: string;
  /** {name} {card}, and {target}. */
  plays: string;
  playsOn: string;
  answersNo: string;
  usesPlay: string;
  noPlayForNo: string;

  chips: string;
  chip: string;
  chipsHelp: string;
  chipOwn: string;
  chipWith: string;
  owes: string;
  shortChip: string;
  shortForgiven: string;
  shackAlong: string;

  repayTitle: string;
  repayHint: string;
  repayWho: string;
  repayGive: string;
  repayMoney: string;
  repayProperty: string;
  repayBank: string;
  repayAny: string;
  waitReceived: string;
  waitColor: string;
  receivedFrom: string;
  receivedUse: string;

  wantsChip: string;
  wantsBank: string;
  wantsProperty: string;
  wantsColor: string;
  wantsHand: Record<"property" | "money" | "action", string>;
  wantsTrade: string;
  wantsRepossession: string;
  wantsTax: string;
  noneOfThat: string;

  keepOne: string;
  keeping: string;
  shareOut: string;
  restTo: string;
  given: string;
  giveN: string;
  shackTo: string;

  pickFrom: string;
  nextPlayer: string;
  takeN: string;
  superHelp: string;
  superWilds: string;
  nobodyHas: string;
  categories: Record<"property" | "money" | "action", string>;
  aimAny: string;
  aimTough: string;
  aimShack: string;
  hasShack: string;
  playOn: string;

  why: Record<"forcedDebt" | "heist" | "marketCrash" | "shack" | "repossession" | "taxCollector" | "unfairTrade" | "passGoGoGo" | "toughLuck", string>;

  evChip: string;
  evRepaid: string;
  evTookN: string;
  evTrade: string;
  evGave: string;
  evFoundNone: string;
  /** Said over the van. */
  takesNFromYou: string;
  youTakeN: string;
  takesN: string;
  tradesWithYou: string;
  youTrade: string;
  givesAway: string;
  youGiveAway: string;
  takesYourChip: string;
  youTakeChip: string;
  repaysYou: string;
  youRepay: string;
  lostN: string;
  gotN: string;
  lostChip: string;
  gotChip: string;

  /** The rules page. */
  rules: {
    overview: string;
    setup: string[];
    draw: string;
    play: string;
    end: string;
    winning: string;
    debtTitle: string;
    debt: string[];
    pay: string[];
    shackNote: string;
    wilds: string[];
  };
}
