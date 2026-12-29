import type { Translations, CardTypeLabels, NoMercyCard } from "../i18n";

export const PropertyColor = {
  Brown: "brown",
  LightBlue: "lightBlue",
  Pink: "pink",
  Orange: "orange",
  Red: "red",
  Yellow: "yellow",
  Green: "green",
  DarkBlue: "darkBlue",
  Railroad: "railroad",
  Utility: "utility",
  Unassigned: "unassigned",
} as const;

export type PropertyColor = (typeof PropertyColor)[keyof typeof PropertyColor];

export const CardType = {
  Money: "money",
  Property: "property",
  PropertyWildcard: "propertyWildcard",
  RentDual: "rentDual",
  RentWild: "rentWild",
  PassGo: "passGo",
  SlyDeal: "slyDeal",
  ForceDeal: "forceDeal",
  DealBreaker: "dealBreaker",
  DebtCollector: "debtCollector",
  Birthday: "birthday",
  JustSayNo: "justSayNo",
  DoubleTheRent: "doubleTheRent",
  House: "house",
  Hotel: "hotel",
  // No Mercy only
  DoubleRentDual: "doubleRentDual",
  DoubleRentWild: "doubleRentWild",
  ForcedDebt: "forcedDebt",
  GoAgain: "goAgain",
  Heist: "heist",
  MarketCrash: "marketCrash",
  PassGoGoGo: "passGoGoGo",
  Repossession: "repossession",
  Shack: "shack",
  SuperSlyDeal: "superSlyDeal",
  TaxCollector: "taxCollector",
  ToughLuck: "toughLuck",
  UnfairTrade: "unfairTrade",
  Yoink: "yoink",
} as const;

export type CardType = (typeof CardType)[keyof typeof CardType];

export interface Card {
  id: string;
  type: CardType;
  value: number;
  name?: string;
  colors?: PropertyColor[];
}

/** Which deck and rules a room plays. */
export type GameMode = "house" | "noMercy";

export interface GameSettings {
  /** Missing means "house". */
  mode?: GameMode;
  maxHandSize: number;
  turnTimer: number;
  allowDuplicateSets: boolean;
  wildcardFlipCountsAsMove: boolean;
  botSpeed: "slow" | "normal" | "fast" | "instant";
  movesPerTurn: number;
  setsToWin: number;
  requireHouseBeforeHotel: boolean;
  drawCardsPerTurn: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  mode: "house",
  maxHandSize: 7,
  turnTimer: 30,
  allowDuplicateSets: true,
  wildcardFlipCountsAsMove: false,
  botSpeed: "normal",
  movesPerTurn: 3,
  setsToWin: 3,
  requireHouseBeforeHotel: true,
  drawCardsPerTurn: 2,
};

/** What a Shack adds to the rent, before any doubling. */
export const SHACK_RENT = 5;

/** The rules No Mercy brings along. The host cannot change these; the turn
 *  timer, the bots' speed and who can see the room stay free. */
export const NO_MERCY_SETTINGS = {
  mode: "noMercy",
  maxHandSize: 7,
  allowDuplicateSets: false,
  wildcardFlipCountsAsMove: false,
  movesPerTurn: 3,
  setsToWin: 3,
  drawCardsPerTurn: 2,
  requireHouseBeforeHotel: true,
} as const satisfies Partial<GameSettings>;

export const isNoMercy = (settings: Pick<GameSettings, "mode">) => settings.mode === "noMercy";
export const maxPlayersFor = (settings: Pick<GameSettings, "mode">) => (isNoMercy(settings) ? 5 : 6);

export interface SettingsRuleSet {
  id: string;
  name: string;
  settings: GameSettings;
  builtIn?: boolean;
}

export const BUILT_IN_RULE_SETS: SettingsRuleSet[] = [
  {
    id: "house",
    name: "House",
    settings: { ...DEFAULT_SETTINGS },
    builtIn: true,
  },
  {
    id: "shobita",
    name: "Shobita",
    settings: {
      ...DEFAULT_SETTINGS,
      wildcardFlipCountsAsMove: true,
      requireHouseBeforeHotel: false,
      maxHandSize: 999,
      turnTimer: 60,
    },
    builtIn: true,
  },
  {
    id: "blitz",
    name: "Blitz",
    settings: {
      ...DEFAULT_SETTINGS,
      turnTimer: 15,
      setsToWin: 2,
      drawCardsPerTurn: 3,
      botSpeed: "fast",
    },
    builtIn: true,
  },
  {
    id: "crazy",
    name: "Crazy",
    settings: {
      mode: "house",
      maxHandSize: 999,
      turnTimer: 30,
      allowDuplicateSets: false,
      wildcardFlipCountsAsMove: true,
      botSpeed: "fast",
      movesPerTurn: 5,
      setsToWin: 5,
      requireHouseBeforeHotel: false,
      drawCardsPerTurn: 5,
    },
    builtIn: true,
  },
  {
    id: "noMercy",
    name: "No Mercy",
    settings: { ...DEFAULT_SETTINGS, ...NO_MERCY_SETTINGS },
    builtIn: true,
  },
];

export function getCustomRuleSets(): SettingsRuleSet[] {
  try {
    const raw = localStorage.getItem("customSettingsRuleSets") || localStorage.getItem("customSettingsProfiles");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomRuleSets(ruleSets: SettingsRuleSet[]): void {
  localStorage.setItem("customSettingsRuleSets", JSON.stringify(ruleSets));
}

export function settingsMatchRuleSet(
  settings: GameSettings,
  ruleSet: SettingsRuleSet,
): boolean {
  // No Mercy stays No Mercy at any speed.
  if (isNoMercy(settings) || isNoMercy(ruleSet.settings)) {
    return isNoMercy(settings) && isNoMercy(ruleSet.settings);
  }
  const keys: (keyof GameSettings)[] = [
    "maxHandSize",
    "turnTimer",
    "allowDuplicateSets",
    "wildcardFlipCountsAsMove",
    "botSpeed",
    "movesPerTurn",
    "setsToWin",
    "requireHouseBeforeHotel",
    "drawCardsPerTurn",
  ];
  return keys.every((k) => settings[k] === ruleSet.settings[k]);
}

export interface PropertySet {
  color: PropertyColor;
  cards: Card[];
  house: Card | null;
  hotel: Card | null;
  /** No Mercy's only building. It may stand on an unfinished group. */
  shack?: Card | null;
}

export interface ClientPlayer {
  id: string;
  name: string;
  handCount: number;
  bank: Card[];
  properties: PropertySet[];
  connected: boolean;
  hand?: Card[];
  isBot?: boolean;
  isHost: boolean;
  /** No Mercy: who holds each of this player's own debt chips, or null while
   *  they still have it themselves. */
  debtChips?: (string | null)[];
}

export const GamePhase = {
  Waiting: "waiting",
  Playing: "playing",
  Finished: "finished",
} as const;

export type GamePhase = (typeof GamePhase)[keyof typeof GamePhase];

export const TurnPhase = {
  Draw: "draw",
  Play: "play",
  Discard: "discard",
  ActionPending: "actionPending",
} as const;

export type TurnPhase = (typeof TurnPhase)[keyof typeof TurnPhase];

/** One target's Just Say No exchange with whoever played the action. */
export interface JustSayNoChain {
  /** Whoever said no last; the other side has to answer. */
  targetPlayerId: string;
  /** The target this exchange belongs to. */
  initiatorTargetId: string;
  depth: number;
}

/** How a rent came about. */
export interface RentParts {
  base: number;
  house?: number;
  hotel?: number;
  shack?: number;
  /** 2 when doubled, 4 when doubled twice. */
  times?: number;
}

/** What a card counts as for Tough Luck. */
export type CardCategory = "property" | "money" | "action";
export const CATEGORIES: CardCategory[] = ["property", "money", "action"];
export function cardCategory(card: Card): CardCategory {
  if (card.type === CardType.Money) return "money";
  return card.type === CardType.Property || card.type === CardType.PropertyWildcard ? "property" : "action";
}

/** A card that repaid a debt. Its new owner banks or plays it at once. */
export interface ReceivedCard {
  playerId: string;
  fromPlayerId: string;
  card: Card;
  expiresAt?: number | null;
}

export interface PendingAction {
  type:
    | "rent"
    | "debtCollector"
    | "birthday"
    | "slyDeal"
    | "forceDeal"
    | "dealBreaker"
    // No Mercy only. All of its rents are "rent".
    | "yoink"
    | "forcedDebt"
    | "heist"
    | "marketCrash"
    | "repossession"
    | "superSlyDeal"
    | "taxCollector"
    | "toughLuck"
    | "unfairTrade";
  /** Usually whoever's turn it is, but a card that repaid a debt is played by
   *  its new owner. */
  sourcePlayerId: string;
  targetPlayerIds: string[];
  amount?: number;
  respondedPlayerIds: string[];
  /** The colour rent is being charged for. */
  color?: PropertyColor;
  /** Every open exchange, at most one per target. */
  justSayNoChains?: JustSayNoChain[];
  /** The exchange that concerns this player, if any. */
  justSayNoChain?: JustSayNoChain;
  /**
   * Server time at which this player is answered for, or, when the table is
   * waiting on others, at which the last of them is. Null with the timer off.
   * Compare against serverNow, as for turn.expiresAt.
   */
  responseExpiresAt?: number | null;
  selectedCards?: {
    sourceCardId?: string;
    targetCardId?: string;
    targetSetColor?: PropertyColor;
    /** Heist and Market Crash: the card picked from each target. */
    picks?: Record<string, string>;
    color?: PropertyColor;
    category?: CardCategory;
  };
  doubled?: boolean;
  parts?: RentParts;
}

export interface PendingWildcardAssignment {
  playerId: string;
  cardId: string;
  availableColors: PropertyColor[];
  expiresAt?: number | null;
}

/** Something that happened at the table, in the order it happened. */
export interface GameEvent {
  /** Increasing for the life of the room, rematches included. */
  id: number;
  at: number;
  kind:
    | "payment"
    | "rentCharged"
    | "debtCharged"
    | "birthday"
    | "slyDeal"
    | "dealBreaker"
    | "forceDeal"
    | "justSayNo"
    | "played"
    | "banked"
    | "discarded"
    | "drew"
    | "turnStarted"
    | "won"
    // No Mercy only
    | "debtTaken" // actor holds one of target's chips now
    | "debtRepaid" // actor gave target a card and has the chip back
    | "heist"
    | "marketCrash"
    | "superSlyDeal"
    | "toughLuck"
    | "unfairTrade"
    | "gaveAway"; // actor gave target cards
  actorId: string;
  targetId?: string;
  /** forceDeal: [taken, given]. */
  cards?: Card[];
  amount?: number;
  owed?: number;
  color?: PropertyColor;
  reason?: "rent" | "debtCollector" | "birthday" | "yoink" | "forcedDebt" | "repossession" | "taxCollector";
  /** unfairTrade: what the target got. */
  cardsBack?: Card[];
  category?: CardCategory;
  /** On a payment: it fell short and cost a debt chip. */
  debt?: boolean;
  /** On a payment: Shacks that went along with a property, not counted. */
  along?: Card[];
  doubled?: boolean;
  parts?: RentParts;
  /** The card came from a repaid debt. */
  received?: boolean;
}

export interface TurnState {
  playerId: string;
  cardsPlayed: number;
  phase: TurnPhase;
  pendingAction: PendingAction | null;
  pendingWildcardAssignments?: PendingWildcardAssignment[];
  pendingWildcardAssignment: PendingWildcardAssignment | null;
  rentMultiplier: number;
  expiresAt: number | null;
  pausedTimeLeft: number | null;
  receivedCard?: ReceivedCard | null;
  /** Which of the player's own chips fell due this turn. */
  debtsDue?: number[];
  goAgain?: boolean;
}

export interface ClientGameState {
  id: string;
  players: ClientPlayer[];
  deckCount: number;
  discardPile: Card[];
  currentPlayerIndex: number;
  phase: GamePhase;
  turn: TurnState | null;
  winner: string | null;
  createdAt: number;
  lastActivityAt: number;
  startedAt?: number;
  settings: GameSettings;
  /** Public rooms are listed in the lobby browser and can be spectated. */
  isPublic?: boolean;
  /** The latest 40 events, oldest first. */
  events: GameEvent[];
  /** Server clock when this snapshot was sent — see useTurnTimer. */
  serverNow?: number;
}

/** A public room as shown in the lobby browser. */
export interface PublicRoomSummary {
  roomCode: string;
  hostName: string;
  playerCount: number;
  botCount: number;
  maxPlayers: number;
  spectatorCount: number;
  phase: GamePhase;
  createdAt: number;
  /** False once the game has started or the room is full. */
  joinable: boolean;
  settings: Pick<
    GameSettings,
    | "mode"
    | "turnTimer"
    | "movesPerTurn"
    | "setsToWin"
    | "maxHandSize"
    | "allowDuplicateSets"
  >;
}

export const SET_SIZE: Record<PropertyColor, number> = {
  [PropertyColor.Brown]: 2,
  [PropertyColor.LightBlue]: 3,
  [PropertyColor.Pink]: 3,
  [PropertyColor.Orange]: 3,
  [PropertyColor.Red]: 3,
  [PropertyColor.Yellow]: 3,
  [PropertyColor.Green]: 3,
  [PropertyColor.DarkBlue]: 2,
  [PropertyColor.Railroad]: 4,
  [PropertyColor.Utility]: 2,
  [PropertyColor.Unassigned]: 999,
};

export const PROPERTY_COLOR_LABEL: Record<PropertyColor, string> = {
  [PropertyColor.Brown]: "Brown",
  [PropertyColor.LightBlue]: "Light Blue",
  [PropertyColor.Pink]: "Pink",
  [PropertyColor.Orange]: "Orange",
  [PropertyColor.Red]: "Red",
  [PropertyColor.Yellow]: "Yellow",
  [PropertyColor.Green]: "Green",
  [PropertyColor.DarkBlue]: "Dark Blue",
  [PropertyColor.Railroad]: "Railroad",
  [PropertyColor.Utility]: "Utility",
  [PropertyColor.Unassigned]: "Rainbow",
};

export const SOCIALIST_PROPERTY_COLOR_LABEL: Record<PropertyColor, string> = {
  [PropertyColor.Brown]: "Brown",
  [PropertyColor.LightBlue]: "Light Blue",
  [PropertyColor.Pink]: "Pink",
  [PropertyColor.Orange]: "Orange",
  [PropertyColor.Red]: "Red",
  [PropertyColor.Yellow]: "Yellow",
  [PropertyColor.Green]: "Green",
  [PropertyColor.DarkBlue]: "Dark Blue",
  [PropertyColor.Railroad]: "Rail",
  [PropertyColor.Utility]: "Energy",
  [PropertyColor.Unassigned]: "Rainbow",
};

/**
 * Localized property-color name.
 *
 * `t` is threaded in rather than read from the store so this stays a pure
 * function — components already hold `t` from useI18n(), and that keeps them
 * re-rendering on a locale switch. The English maps above remain as the
 * fallback for dev tooling that has no translations handy.
 */
export function getPropertyColorLabel(
  t: Translations,
  color: PropertyColor,
  useSocialistTheme: boolean,
): string {
  const key = color === PropertyColor.Unassigned ? "rainbow" : color;
  if (useSocialistTheme && (key === "railroad" || key === "utility")) {
    return t.socialist.colors[key];
  }
  return t.colors[key as keyof Translations["colors"]];
}

export const SOCIALIST_PROPERTY_NAMES: Record<string, string> = {
  "Baltic Avenue": "Stolovaya",
  "Mediterranean Avenue": "The Foundry",
  "Connecticut Avenue": "Kolkhoz",
  "Oriental Avenue": "Grain Silo",
  "Vermont Avenue": "Textile",
  "St. Charles Place": "The Commissariat",
  "Virginia Avenue": "Agitprop Office",
  "States Avenue": "Radio Moscow",
  "New York Avenue": "Pravda HQ",
  "St. James Place": "TASS Bureau",
  "Tennessee Avenue": "Izvestia Office",
  "Indiana Avenue": "Red October Factory",
  "Illinois Avenue": "Munitions",
  "Kentucky Avenue": "Steel Mill",
  "Atlantic Avenue": "Party Academy",
  "Marvin Gardens": "Research Lab",
  "Ventnor Avenue": "Space Program",
  "North Carolina Avenue": "Gas Pipeline",
  "Pacific Avenue": "Oil Field",
  "Pennsylvania Avenue": "Refinery",
  Boardwalk: "Politburo",
  "Park Place": "The Kremlin",
  "B&O Railroad": "Ural Rail",
  "Pennsylvania Railroad": "Moscow Rail",
  "Reading Railroad": "Trans-Siberian Rail",
  "Short Line": "Volga Rail",
  "Electric Company": "Atomic Power",
  "Water Works": "Hydro Dam",
};

export function getPropertyName(
  name: string,
  useSocialistTheme: boolean,
): string {
  if (!useSocialistTheme) return name;
  return SOCIALIST_PROPERTY_NAMES[name] || name;
}

/** Property colours, used everywhere a colour group is drawn. */
export const PROPERTY_COLOR_HEX: Record<PropertyColor, string> = {
  [PropertyColor.Brown]: "#7b4a2b",
  [PropertyColor.LightBlue]: "#8fd3f0",
  [PropertyColor.Pink]: "#cb2f80",
  [PropertyColor.Orange]: "#f28c1e",
  [PropertyColor.Red]: "#db2b2b",
  [PropertyColor.Yellow]: "#f9d71c",
  [PropertyColor.Green]: "#1b8141",
  [PropertyColor.DarkBlue]: "#1f3fa0",
  [PropertyColor.Railroad]: "#1d1d1f",
  [PropertyColor.Utility]: "#b9d6a3",
  [PropertyColor.Unassigned]: "#ffffff",
};

/** Readable text colour on each property colour (all at least 4.5:1). */
export const PROPERTY_COLOR_FG: Record<PropertyColor, string> = {
  [PropertyColor.Brown]: "#ffffff",
  [PropertyColor.LightBlue]: "#141414",
  [PropertyColor.Pink]: "#ffffff",
  [PropertyColor.Orange]: "#141414",
  [PropertyColor.Red]: "#ffffff",
  [PropertyColor.Yellow]: "#141414",
  [PropertyColor.Green]: "#ffffff",
  [PropertyColor.DarkBlue]: "#ffffff",
  [PropertyColor.Railroad]: "#ffffff",
  [PropertyColor.Utility]: "#141414",
  [PropertyColor.Unassigned]: "#141414",
};

export const CARD_TYPE_LABEL: Record<CardType, string> = {
  [CardType.Money]: "Money",
  [CardType.Property]: "Property",
  [CardType.PropertyWildcard]: "Wild Property",
  [CardType.RentDual]: "Rent",
  [CardType.RentWild]: "Wild Rent",
  [CardType.PassGo]: "Pass Go",
  [CardType.SlyDeal]: "Sly Deal",
  [CardType.ForceDeal]: "Force Deal",
  [CardType.DealBreaker]: "Deal Breaker",
  [CardType.DebtCollector]: "Debt Collector",
  [CardType.Birthday]: "It's My Birthday",
  [CardType.JustSayNo]: "Just Say No",
  [CardType.DoubleTheRent]: "Double Rent",
  [CardType.House]: "House",
  [CardType.Hotel]: "Hotel",
  [CardType.DoubleRentDual]: "Double Rent",
  [CardType.DoubleRentWild]: "Wild Double Rent",
  [CardType.ForcedDebt]: "Forced Debt",
  [CardType.GoAgain]: "Go Again",
  [CardType.Heist]: "Heist",
  [CardType.MarketCrash]: "Market Crash",
  [CardType.PassGoGoGo]: "Pass Go, Go, Go!",
  [CardType.Repossession]: "Repossession",
  [CardType.Shack]: "Shack",
  [CardType.SuperSlyDeal]: "Super Sly Deal",
  [CardType.TaxCollector]: "Tax Collector",
  [CardType.ToughLuck]: "Tough Luck",
  [CardType.UnfairTrade]: "Unfair Trade",
  [CardType.Yoink]: "Yoink!",
};

export const SOCIALIST_CARD_TYPE_LABEL: Record<CardType, string> = {
  [CardType.Money]: "Ledger",
  [CardType.Property]: "State Asset",
  [CardType.PropertyWildcard]: "General Asset",
  [CardType.RentDual]: "Levy",
  [CardType.RentWild]: "General Levy",
  [CardType.PassGo]: "Production Quota",
  [CardType.SlyDeal]: "Requisition",
  [CardType.ForceDeal]: "Asset Exchange",
  [CardType.DealBreaker]: "Nationalization",
  [CardType.DebtCollector]: "Party Dues",
  [CardType.Birthday]: "Union Dues",
  [CardType.JustSayNo]: "Counter-Intelligence",
  [CardType.DoubleTheRent]: "State Surplus",
  [CardType.House]: "Marx Monument",
  [CardType.Hotel]: "Lenin Mausoleum",
  [CardType.DoubleRentDual]: "Double Levy",
  [CardType.DoubleRentWild]: "General Double Levy",
  [CardType.ForcedDebt]: "Forced Loan",
  [CardType.GoAgain]: "Extra Shift",
  [CardType.Heist]: "Bank Raid",
  [CardType.MarketCrash]: "Crisis of Capital",
  [CardType.PassGoGoGo]: "Record Harvest",
  [CardType.Repossession]: "Land Reform",
  [CardType.Shack]: "Communal Hut",
  [CardType.SuperSlyDeal]: "Mass Requisition",
  [CardType.TaxCollector]: "Redistribution",
  [CardType.ToughLuck]: "House Search",
  [CardType.UnfairTrade]: "Treasury Swap",
  [CardType.Yoink]: "Emergency Levy",
};

/** Card-type key → the key used in `Translations["cardTypes"]`. */
const CARD_TYPE_KEY: Partial<Record<CardType, keyof CardTypeLabels>> = {
  [CardType.Money]: "money",
  [CardType.Property]: "property",
  [CardType.PropertyWildcard]: "wildProperty",
  [CardType.RentDual]: "rent",
  [CardType.RentWild]: "wildRent",
  [CardType.PassGo]: "passGo",
  [CardType.SlyDeal]: "slyDeal",
  [CardType.ForceDeal]: "forceDeal",
  [CardType.DealBreaker]: "dealBreaker",
  [CardType.DebtCollector]: "debtCollector",
  [CardType.Birthday]: "birthday",
  [CardType.JustSayNo]: "justSayNo",
  [CardType.DoubleTheRent]: "doubleRent",
  [CardType.House]: "house",
  [CardType.Hotel]: "hotel",
};

/** Localized card name. See `getPropertyColorLabel` on why `t` is a param. */
export function getCardTypeLabel(
  t: Translations,
  type: CardType,
  useSocialistTheme: boolean,
): string {
  const key = CARD_TYPE_KEY[type];
  if (!key) return t.modes[useSocialistTheme ? "socialistCards" : "cards"][type as NoMercyCard];
  return useSocialistTheme ? t.socialist.cardTypes[key] : t.cardTypes[key];
}

export const RENT_VALUES: Record<PropertyColor, number[]> = {
  [PropertyColor.Brown]: [1, 2],
  [PropertyColor.LightBlue]: [1, 2, 3],
  [PropertyColor.Pink]: [1, 2, 4],
  [PropertyColor.Orange]: [1, 3, 5],
  [PropertyColor.Red]: [2, 3, 6],
  [PropertyColor.Yellow]: [2, 4, 6],
  [PropertyColor.Green]: [2, 4, 7],
  [PropertyColor.DarkBlue]: [3, 8],
  [PropertyColor.Railroad]: [1, 2, 3, 4],
  [PropertyColor.Utility]: [1, 2],
  [PropertyColor.Unassigned]: [0],
};

/** The ten-colour wildcard: worth nothing, and it cannot stand on its own. */
export function isRainbowWildcard(card: Card): boolean {
  return (
    card.type === CardType.PropertyWildcard && (card.colors?.length ?? 0) > 2
  );
}

export function isSetComplete(set: PropertySet): boolean {
  return set.cards.length >= SET_SIZE[set.color];
}

export function isPlayerWaitingForAction(
  gameState: ClientGameState,
  playerId: string,
): boolean {
  if (
    gameState.turn?.pendingWildcardAssignments?.some(
      (a) => a.playerId === playerId,
    )
  ) {
    return true;
  }
  if (gameState.turn?.pendingWildcardAssignment?.playerId === playerId) {
    return true;
  }
  if (gameState.turn?.receivedCard?.playerId === playerId) return true;

  const pendingAction = gameState.turn?.pendingAction;
  if (!pendingAction) return false;

  return mustAnswer(pendingAction, playerId) !== null;
}

/** Every open Just Say No exchange, whichever shape the server sent. */
export function openChains(action: PendingAction): JustSayNoChain[] {
  if (action.justSayNoChains) return action.justSayNoChains;
  return action.justSayNoChain ? [action.justSayNoChain] : [];
}

/** What this player owes the pending action: a reply to it, a reply to a
 *  Just Say No, or nothing. */
export function mustAnswer(
  action: PendingAction,
  playerId: string,
): "action" | JustSayNoChain | null {
  const chains = openChains(action);
  const mine = chains.find(
    (c) =>
      c.targetPlayerId !== playerId &&
      (action.sourcePlayerId === playerId || c.initiatorTargetId === playerId),
  );
  if (mine) return mine;
  // Older servers hold everyone else while one exchange is open.
  if (chains.length > 0 && !action.justSayNoChains) return null;
  if (chains.some((c) => c.initiatorTargetId === playerId)) return null;
  return action.targetPlayerIds.includes(playerId) &&
    !action.respondedPlayerIds.includes(playerId)
    ? "action"
    : null;
}

export function bankTotal(player: Pick<ClientPlayer, "bank">): number {
  return player.bank.reduce((sum, card) => sum + card.value, 0);
}

export function completeSetCount(
  player: Pick<ClientPlayer, "properties">,
  allowDuplicateSets: boolean,
): number {
  const full = player.properties.filter(isSetComplete);
  return allowDuplicateSets
    ? full.length
    : new Set(full.map((s) => s.color)).size;
}

export function calculateRent(set: PropertySet): number {
  if (set.color === PropertyColor.Unassigned) return 0;
  const cardsCount = Math.min(set.cards.length, SET_SIZE[set.color]);
  if (cardsCount === 0) return 0;

  let rent = RENT_VALUES[set.color][cardsCount - 1];

  // Add house/hotel if set is complete
  if (isSetComplete(set)) {
    if (set.house) rent += 3;
    if (set.hotel) rent += 4;
  }
  if (set.shack) rent += SHACK_RENT;

  return rent;
}

/**
 * A banner shown to every connected client — a scheduled restart, most often.
 *
 * `scheduledAt` is absolute rather than a remaining duration so the countdown
 * stays correct across reconnects and across the restart itself.
 */
export interface ServerNotice {
  /** Stable across rebroadcasts, so a dismissal sticks to one announcement. */
  id: string;
  kind: "maintenance" | "custom";
  /** Epoch ms — when the server expects to go down. */
  scheduledAt: number;
  /** Only for kind "custom". Shown verbatim, so it is not translated. */
  message?: string;
  /** Epoch ms — when a non-maintenance announcement should disappear. */
  expiresAt?: number;
  /** Custom notices are announcements by default; opt in to a countdown. */
  showCountdown?: boolean;
}

export type ServerMessage =
  | {
      type: "ROOM_JOINED";
      payload: {
        playerId: string;
        /** Private: whoever has this can take the seat back. */
        reconnectToken?: string;
        roomCode: string;
        state: ClientGameState;
      };
    }
  | { type: "GAME_STATE_UPDATE"; payload: { state: ClientGameState } }
  | { type: "ERROR"; payload: { message: string } }
  | { type: "PLAYER_JOINED"; payload: { playerName: string; playerId: string } }
  | { type: "PLAYER_LEFT"; payload: { playerId: string } }
  | { type: "GAME_STARTED" }
  | { type: "TURN_STARTED"; payload: { playerId: string } }
  | { type: "ACTION_REQUIRED"; payload: { action: PendingAction } }
  | { type: "GAME_ENDED"; payload: { winnerId: string; winnerName: string } }
  | { type: "REMATCH_STARTED"; payload: { state: ClientGameState } }
  | { type: "RETURNED_TO_LOBBY" }
  | { type: "ONLINE_COUNT"; payload: { count: number } }
  | {
      type: "SERVER_NOTICE";
      payload: { notice: ServerNotice | null; serverNow: number };
    }
  | { type: "PUBLIC_ROOMS"; payload: { rooms: PublicRoomSummary[] } }
  | {
      type: "SPECTATING";
      payload: { roomCode: string; state: ClientGameState };
    }
  | { type: "SPECTATE_ENDED"; payload: { reason: string } };
