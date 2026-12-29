export enum PropertyColor {
  Brown = "brown",
  LightBlue = "lightBlue",
  Pink = "pink",
  Orange = "orange",
  Red = "red",
  Yellow = "yellow",
  Green = "green",
  DarkBlue = "darkBlue",
  Railroad = "railroad",
  Utility = "utility",
  Unassigned = "unassigned", // Used for Rainbow wildcard sets
}

export enum CardType {
  Money = "money",
  Property = "property",
  PropertyWildcard = "propertyWildcard",
  RentDual = "rentDual",
  RentWild = "rentWild",
  PassGo = "passGo",
  SlyDeal = "slyDeal",
  ForceDeal = "forceDeal",
  DealBreaker = "dealBreaker",
  DebtCollector = "debtCollector",
  Birthday = "birthday",
  JustSayNo = "justSayNo",
  DoubleTheRent = "doubleTheRent",
  House = "house",
  Hotel = "hotel",
  // No Mercy only
  DoubleRentDual = "doubleRentDual",
  DoubleRentWild = "doubleRentWild",
  ForcedDebt = "forcedDebt",
  GoAgain = "goAgain",
  Heist = "heist",
  MarketCrash = "marketCrash",
  PassGoGoGo = "passGoGoGo",
  Repossession = "repossession",
  Shack = "shack",
  SuperSlyDeal = "superSlyDeal",
  TaxCollector = "taxCollector",
  ToughLuck = "toughLuck",
  UnfairTrade = "unfairTrade",
  Yoink = "yoink",
}

export interface Card {
  id: string;
  type: CardType;
  value: number;
  name?: string;
  colors?: PropertyColor[];
}

/** Which deck and rules a room plays. "house" is everything before No Mercy. */
export type GameMode = "house" | "noMercy";

export interface GameSettings {
  /** Missing in rooms from before there was a choice: those are "house". */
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

/** Debt chips each player starts a No Mercy game with. */
export const DEBT_CHIPS = 3;
/** What a Shack adds to the rent, before any doubling. */
export const SHACK_RENT = 5;

/**
 * No Mercy is a fixed rule set, so these are not up to the host while it is
 * on. The turn timer, the bots' speed and the room's visibility still are:
 * they change the pace, not the rules.
 */
export const NO_MERCY_SETTINGS = {
  maxHandSize: 7,
  allowDuplicateSets: false,
  wildcardFlipCountsAsMove: false,
  movesPerTurn: 3,
  setsToWin: 3,
  drawCardsPerTurn: 2,
  requireHouseBeforeHotel: true,
} as const satisfies Partial<GameSettings>;

export function isNoMercy(settings: GameSettings): boolean {
  return settings.mode === "noMercy";
}

export function maxPlayersFor(settings: GameSettings): number {
  return isNoMercy(settings) ? 5 : 6;
}

/**
 * Settings handed to us by a client are untrusted — they arrive on the
 * room-creation endpoint before anybody has joined, so there is no host to
 * vouch for them. Keep only known keys carrying a plausible value; anything
 * else falls back to the room's default rather than reaching the engine.
 */
export function sanitizeSettings(input: unknown): Partial<GameSettings> {
  if (!input || typeof input !== "object") return {};
  const raw = input as Record<string, unknown>;
  const out: Partial<GameSettings> = {};

  type NumericKey =
    | "maxHandSize"
    | "turnTimer"
    | "movesPerTurn"
    | "setsToWin"
    | "drawCardsPerTurn";
  type BooleanKey =
    | "allowDuplicateSets"
    | "wildcardFlipCountsAsMove"
    | "requireHouseBeforeHotel";

  const int = (key: NumericKey, min: number, max: number) => {
    const value = raw[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return;
    out[key] = Math.round(Math.min(max, Math.max(min, value)));
  };
  const bool = (key: BooleanKey) => {
    const value = raw[key];
    if (typeof value === "boolean") out[key] = value;
  };

  // maxHandSize 999 is the panel's "no limit"; turnTimer 0 is "off".
  int("maxHandSize", 1, 999);
  int("turnTimer", 0, 600);
  int("movesPerTurn", 1, 5);
  int("setsToWin", 1, 5);
  int("drawCardsPerTurn", 1, 5);
  bool("allowDuplicateSets");
  bool("wildcardFlipCountsAsMove");
  bool("requireHouseBeforeHotel");
  if (raw.mode === "house" || raw.mode === "noMercy") out.mode = raw.mode;
  if (
    raw.botSpeed === "slow" ||
    raw.botSpeed === "normal" ||
    raw.botSpeed === "fast" ||
    raw.botSpeed === "instant"
  ) {
    out.botSpeed = raw.botSpeed;
  }

  return out;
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
  [PropertyColor.Unassigned]: 999, // Unassigned wildcards can stack infinitely
};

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

export interface PropertySet {
  color: PropertyColor;
  cards: Card[];
  house: Card | null;
  hotel: Card | null;
  /** No Mercy's only building. It may stand on an incomplete group. */
  shack?: Card | null;
}

/** The ten-colour wildcard: worth nothing, and it cannot stand on its own. */
export function isRainbowWildcard(card: Card): boolean {
  return (
    card.type === CardType.PropertyWildcard && (card.colors?.length ?? 0) > 2
  );
}

export function isSetComplete(set: PropertySet): boolean {
  return set.cards.length >= SET_SIZE[set.color];
}

export function getSetRent(set: PropertySet): number {
  const rents = RENT_VALUES[set.color];
  const idx = Math.min(set.cards.length, rents.length) - 1;
  if (idx < 0) return 0;
  let rent = rents[idx]!;
  if (isSetComplete(set) && set.house) rent += 3;
  if (isSetComplete(set) && set.hotel) rent += 4;
  if (set.shack) rent += SHACK_RENT;
  return rent;
}

export interface Player {
  id: string;
  name: string;
  hand: Card[];
  bank: Card[];
  properties: PropertySet[];
  connected: boolean;
  isBot?: boolean;
  /**
   * No Mercy: this player's own debt chips. Each entry is the id of whoever
   * holds that chip, or null while its owner still has it.
   */
  debtChips?: (string | null)[];
  /**
   * Proves a returning client owns this seat. Player ids are public, so they
   * cannot. Sent only to the owner, in ROOM_JOINED; never put it in a client
   * state. Missing for bots and for seats from snapshots older than the field.
   */
  reconnectToken?: string;
}

export enum GamePhase {
  Waiting = "waiting",
  Playing = "playing",
  Finished = "finished",
}

export enum TurnPhase {
  Draw = "draw",
  Play = "play",
  Discard = "discard",
  ActionPending = "actionPending",
}

/** One target's Just Say No exchange with whoever played the action. */
export interface JustSayNoChain {
  targetPlayerId: string; // whoever said no last
  initiatorTargetId: string; // the target who first played JSN in this chain
  depth: number; // odd = target said no, even = source countered
}

/** How a rent came about, so that whoever pays can check it. */
export interface RentParts {
  /** For the properties alone. */
  base: number;
  house?: number;
  hotel?: number;
  shack?: number;
  /** 2 when doubled, 4 when doubled twice. */
  times?: number;
}

export interface PendingAction {
  type:
    | "rent"
    | "debtCollector"
    | "birthday"
    | "slyDeal"
    | "forceDeal"
    | "dealBreaker"
    // No Mercy only. Its rent, doubled or not, is plain "rent".
    | "yoink"
    | "forcedDebt"
    | "heist"
    | "marketCrash"
    | "repossession"
    | "superSlyDeal"
    | "taxCollector"
    | "toughLuck"
    | "unfairTrade";
  sourcePlayerId: string;
  targetPlayerIds: string[];
  amount?: number;
  respondedPlayerIds: string[];
  /** The colour rent is being charged for. */
  color?: PropertyColor;
  /** Open Just Say No exchanges, oldest first, at most one per target. */
  justSayNoChains?: JustSayNoChain[];
  /**
   * Compatibility: the oldest open chain here, the chain relevant to the
   * receiving player in a client state.
   */
  justSayNoChain?: JustSayNoChain;
  /**
   * When each unsettled target's open question gets answered automatically,
   * by target id. Empty while the turn timer is off. Server only.
   */
  responseDeadlines?: Record<string, number>;
  /**
   * Client states only: the receiving player's own deadline, or the last one
   * still running when the table is waiting on somebody else.
   */
  responseExpiresAt?: number | null;
  /** For sly deal / force deal / deal breaker — which cards are being targeted */
  selectedCards?: {
    sourceCardId?: string;
    targetCardId?: string;
    targetSetColor?: PropertyColor;
    /** Heist and Market Crash: the card picked from each target, by id. */
    picks?: Record<string, string>;
    /** Super Sly Deal */
    color?: PropertyColor;
    /** Tough Luck */
    category?: CardCategory;
  };
  /** The amount already includes a Double Rent. */
  doubled?: boolean;
  /** Rent only. */
  parts?: RentParts;
}

export type CardCategory = "property" | "money" | "action";

/** What a card counts as for Tough Luck: wilds are property, rent is action. */
export function cardCategory(card: Card): CardCategory {
  if (card.type === CardType.Money) return "money";
  return card.type === CardType.Property ||
    card.type === CardType.PropertyWildcard
    ? "property"
    : "action";
}

/**
 * A card just handed over to repay a debt. Whoever got it decides at once:
 * bank it, or play it. It is in nobody's hand meanwhile.
 */
export interface ReceivedCard {
  playerId: string; // who got it and has to decide
  fromPlayerId: string;
  card: Card;
  expiresAt?: number | null;
}

export interface PendingWildcardAssignment {
  playerId: string; // Player who needs to assign the wildcard
  cardId: string; // The wildcard card that needs assignment
  availableColors: PropertyColor[]; // Colors this wildcard can be assigned to
  expiresAt?: number | null; // When it is assigned automatically (timer games)
}

/** A question the table is waiting on: who has to answer it, for which target. */
export interface OpenResponse {
  targetId: string;
  responderId: string;
  chain?: JustSayNoChain;
}

export function getJustSayNoChains(action: PendingAction): JustSayNoChain[] {
  // Snapshots from before chains were per target carry only the single one.
  return (
    action.justSayNoChains ??
    (action.justSayNoChain ? [action.justSayNoChain] : [])
  );
}

/** Everything a pending action still needs an answer to, in answering order. */
export function getOpenResponses(action: PendingAction): OpenResponse[] {
  const chains = getJustSayNoChains(action);
  const inChain = chains.map((chain) => ({
    targetId: chain.initiatorTargetId,
    responderId:
      chain.targetPlayerId === action.sourcePlayerId
        ? chain.initiatorTargetId
        : action.sourcePlayerId,
    chain,
  }));
  const unanswered = action.targetPlayerIds
    .filter(
      (id) =>
        !action.respondedPlayerIds.includes(id) &&
        !chains.some((c) => c.initiatorTargetId === id),
    )
    .map((id) => ({ targetId: id, responderId: id }));
  return [...inChain, ...unanswered];
}

export type GameEventKind =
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
  | "debtTaken" // actor now holds one of target's chips
  | "debtRepaid" // actor gave target a card and has the chip back
  | "heist"
  | "marketCrash"
  | "superSlyDeal"
  | "toughLuck"
  | "unfairTrade" // cards: what actor got, cardsBack: what target got
  | "gaveAway"; // Repossession, Tax Collector: actor gave target cards

/** Something that happened at the table. Everyone sees these: no hidden cards. */
export interface GameEvent {
  id: number;
  at: number;
  kind: GameEventKind;
  actorId: string;
  targetId?: string;
  cards?: Card[];
  amount?: number;
  owed?: number;
  color?: PropertyColor;
  reason?:
    | "rent"
    | "debtCollector"
    | "birthday"
    | "yoink"
    | "forcedDebt"
    | "repossession"
    | "taxCollector";
  cardsBack?: Card[];
  category?: CardCategory;
  /** On a payment: it fell short, and a debt chip went along with it. */
  debt?: boolean;
  /** On a payment: Shacks that went along with a property, not counted. */
  along?: Card[];
  doubled?: boolean;
  /** On "rentCharged". */
  parts?: RentParts;
  /** On "played": the card came from a repaid debt. */
  received?: boolean;
  /**
   * Hidden cards, for these players' eyes only. Server only: toClientState
   * turns them into `cards` for those players and drops them for the rest.
   */
  secret?: { cards: Card[]; for: string[] };
}

export interface TurnState {
  playerId: string;
  cardsPlayed: number;
  phase: TurnPhase;
  pendingAction: PendingAction | null;
  pendingWildcardAssignments?: PendingWildcardAssignment[];
  pendingWildcardAssignment: PendingWildcardAssignment | null; // Keep for backward compatibility, but we'll use the array
  rentMultiplier: number; // Tracks active "Double the Rent" multiplier (1 = normal, 2 = doubled, 4 = double-doubled)
  expiresAt: number | null; // Timestamp when the current turn/action expires
  pausedTimeLeft: number | null; // How much time was left when paused
  /** No Mercy: a repaid card waiting for its new owner to use it. */
  receivedCard?: ReceivedCard | null;
  /** No Mercy: which of the player's own chips fell due this turn (indexes). */
  debtsDue?: number[];
  /** No Mercy: Go Again was played, so this player's next turn follows. */
  goAgain?: boolean;
}

export interface GameState {
  id: string;
  players: Player[];
  deck: Card[];
  discardPile: Card[];
  currentPlayerIndex: number;
  phase: GamePhase;
  turn: TurnState | null;
  winner: string | null;
  createdAt: number;
  lastActivityAt: number;
  startedAt?: number;
  settings: GameSettings;
  /** The host's own rules, put aside while No Mercy overrules them. */
  houseRules?: Partial<GameSettings>;
  gameEndedBroadcasted?: boolean;
  /** Public rooms are listed in the lobby browser and can be spectated. */
  isPublic: boolean;
  /** Who runs the room. Never a bot; null only while no human is seated. */
  hostId?: string | null;
  /** The latest events, oldest first. Absent in older snapshots. */
  events?: GameEvent[];
  lastEventId?: number;
}

/** A public room as shown in the lobby browser. Never includes card data. */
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

export type ClientGameState = Omit<
  GameState,
  "deck" | "players" | "events" | "lastEventId" | "hostId" | "houseRules"
> & {
  deckCount: number;
  events: GameEvent[];
  players: ClientPlayer[];
  // Server clock at the moment this snapshot was built. turn.expiresAt is a
  // server timestamp, so a client whose clock disagrees (a drifted container
  // or device clock) can't compare it to its own Date.now(). Pairing the two
  // lets the client work out how much time is actually left.
  serverNow: number;
};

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
  debtChips?: (string | null)[];
}

/** A pending action as one player should see it. */
export function toClientAction(
  action: PendingAction,
  forPlayerId: string,
): PendingAction {
  const { responseDeadlines, ...rest } = action;
  const chains = getJustSayNoChains(action);
  const open = getOpenResponses(action);
  const mine = open.find((r) => r.responderId === forPlayerId);

  // A target who still owes an answer of their own must not be handed somebody
  // else's exchange: the client would take it for the thing to respond to.
  const relevantChain =
    forPlayerId === action.sourcePlayerId
      ? (mine?.chain ?? chains[0])
      : chains.find((c) => c.initiatorTargetId === forPlayerId);

  const deadlines = (mine ? [mine] : open)
    .map((r) => responseDeadlines?.[r.targetId])
    .filter((at) => at !== undefined);

  return {
    ...rest,
    justSayNoChains: chains,
    justSayNoChain: relevantChain,
    responseExpiresAt: deadlines.length ? Math.max(...deadlines) : null,
  };
}

function toClientEvent(event: GameEvent, forPlayerId: string): GameEvent {
  if (!event.secret) return event;
  const { secret, ...open } = event;
  return secret.for.includes(forPlayerId)
    ? { ...open, cards: secret.cards }
    : open;
}

export function toClientState(
  state: GameState,
  forPlayerId: string,
): ClientGameState {
  const { deck, players, events, lastEventId, hostId, houseRules, ...rest } =
    state;
  const action = state.turn?.pendingAction;
  return {
    ...rest,
    turn:
      state.turn && action
        ? { ...state.turn, pendingAction: toClientAction(action, forPlayerId) }
        : state.turn,
    events: (events ?? []).map((e) => toClientEvent(e, forPlayerId)),
    deckCount: deck.length,
    serverNow: Date.now(),
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      bank: p.bank,
      properties: p.properties,
      connected: p.connected,
      hand: p.id === forPlayerId ? p.hand : undefined,
      isBot: p.isBot,
      isHost: p.id === hostId,
      debtChips: p.debtChips,
    })),
  };
}

// WebSocket message types

export type ClientMessage =
  | {
      type: "JOIN_ROOM";
      // reconnectToken claims the caller's previous seat, if it has one.
      // playerId only matters for seats that predate tokens.
      payload: {
        roomCode: string;
        playerName: string;
        playerId?: string;
        reconnectToken?: string;
      };
    }
  | { type: "REMOVE_PLAYER"; payload: { playerIdToRemove: string } }
  | { type: "START_GAME" }
  | { type: "PLAY_CARD_TO_BANK"; payload: { cardId: string } }
  | {
      type: "PLAY_CARD_TO_PROPERTY";
      payload: {
        cardId: string;
        asColor: PropertyColor | null;
        groupWithUnassigned?: boolean;
        createNewSet?: boolean;
      };
    }
  | { type: "PLAY_ACTION_CARD"; payload: PlayActionPayload }
  | { type: "END_TURN" }
  | { type: "DISCARD_CARDS"; payload: { cardIds: string[] } }
  | { type: "PAY_WITH_CARDS"; payload: { cardIds: string[] } }
  | { type: "JUST_SAY_NO" }
  | { type: "ACCEPT_ACTION" }
  | { type: "SELECT_PAYMENT_CARDS"; payload: { cardIds: string[] } }
  | {
      type: "REARRANGE_PROPERTY";
      payload: {
        cardId: string;
        toColor: PropertyColor;
        createNewSet?: boolean;
      };
    }
  | {
      type: "ASSIGN_RECEIVED_WILDCARD";
      payload: { cardId: string; color: PropertyColor };
    }
  // No Mercy: give one hand card to whoever holds one of my chips
  | { type: "REPAY_DEBT"; payload: { holderId: string; cardId: string } }
  // No Mercy: what to do with a card just repaid to me. No play means bank it.
  | { type: "USE_RECEIVED_CARD"; payload: { play?: PlayActionPayload } }
  // No Mercy: answer a Repossession or a Tax Collector
  | { type: "GIVE_AWAY"; payload: GiveAwayPayload }
  | { type: "UPDATE_SETTINGS"; payload: { settings: Partial<GameSettings> } }
  | {
      type: "SET_ROOM_VISIBILITY";
      payload: { isPublic: boolean };
    }
  | { type: "LIST_PUBLIC_ROOMS" }
  | { type: "SPECTATE_ROOM"; payload: { roomCode: string } }
  | { type: "LEAVE_SPECTATE" }
  | { type: "REMATCH" }
  | { type: "RETURN_TO_LOBBY" }
  | { type: "ADD_BOT" }
  | { type: "RESIGN" }
  | { type: "LEAVE_ROOM" }
  | { type: "UPDATE_PLAYER_NAME"; payload: { playerName: string } }
  | {
      type: "DEV_INJECT_CARD";
      payload: {
        cardType: CardType;
        targetPlayerId?: string;
        colors?: PropertyColor[];
      };
    }
  | {
      type: "DEV_GIVE_COMPLETE_SET";
      payload: { color: PropertyColor; targetPlayerId?: string };
    }
  | {
      type: "DEV_SET_MONEY";
      payload: { amount: number; targetPlayerId?: string };
    };

export type PlayActionPayload =
  | { action: "passGo"; cardId: string }
  | {
      action: "slyDeal";
      cardId: string;
      targetPlayerId: string;
      targetCardId: string;
    }
  | {
      action: "forceDeal";
      cardId: string;
      myCardId: string;
      targetPlayerId: string;
      targetCardId: string;
    }
  | {
      action: "dealBreaker";
      cardId: string;
      targetPlayerId: string;
      targetSetColor: PropertyColor;
    }
  | { action: "debtCollector"; cardId: string; targetPlayerId: string }
  | { action: "birthday"; cardId: string }
  | { action: "rentDual"; cardId: string; color: PropertyColor }
  | {
      action: "rentWild";
      cardId: string;
      color: PropertyColor;
      targetPlayerId: string;
    }
  | { action: "doubleTheRent"; cardId: string }
  | { action: "house"; cardId: string; setColor: PropertyColor }
  | { action: "hotel"; cardId: string; setColor: PropertyColor }
  | NoMercyPayload;

/** The cards only No Mercy has. It shares "dealBreaker" with the house deck. */
export type NoMercyPayload =
  // All four rent cards: everybody pays
  | { action: "rent"; cardId: string; color: PropertyColor }
  | { action: "goAgain" | "passGoGoGo"; cardId: string }
  | {
      action:
        | "forcedDebt"
        | "yoink"
        | "unfairTrade"
        | "repossession"
        | "taxCollector";
      cardId: string;
      targetPlayerId: string;
    }
  | {
      action: "toughLuck";
      cardId: string;
      targetPlayerId: string;
      category: CardCategory;
    }
  // One card id per player who has something to take
  | {
      action: "heist" | "marketCrash";
      cardId: string;
      picks: Record<string, string>;
    }
  | { action: "superSlyDeal"; cardId: string; color: PropertyColor }
  | { action: "shack"; cardId: string; setColor: PropertyColor };

export interface GiveAwayPayload {
  /** The one card that stays. */
  keepCardId: string;
  /**
   * Who gets each of the others: card id to player id. A Shack from a group
   * that is broken up goes to somebody who gets a property of that group. It
   * can be left out when that is only one player.
   */
  gifts: Record<string, string>;
}

/**
 * A banner shown to every connected client — a scheduled restart, most often.
 *
 * `scheduledAt` is absolute rather than a remaining duration so the countdown
 * stays correct across reconnects and across the restart itself; the client
 * corrects for its own clock drift using the `serverNow` sent alongside it.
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
        /** Keep this private: it is what gets the seat back after a drop. */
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
