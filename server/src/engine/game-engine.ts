import {
  type Card,
  CardType,
  type GameState,
  GamePhase,
  type Player,
  type PropertySet,
  PropertyColor,
  type TurnState,
  TurnPhase,
  type GameEvent,
  type JustSayNoChain,
  type OpenResponse,
  type PendingAction,
  type PendingWildcardAssignment,
  type PlayActionPayload,
  getJustSayNoChains,
  getOpenResponses,
  SET_SIZE,
  RENT_VALUES,
  type RentParts,
  isSetComplete,
  isRainbowWildcard,
  DEFAULT_SETTINGS,
  NO_MERCY_SETTINGS,
  SHACK_RENT,
  type GameSettings,
  isNoMercy,
  maxPlayersFor,
} from "../models/types.ts";
import { createDeck, createNoMercyDeck, shuffleDeck } from "./deck.ts";
import { NoMercyRules, newDebtChips } from "./no-mercy.ts";

const MIN_PLAYERS = 2;

/** How many events a client state carries. */
const EVENT_LIMIT = 40;
/** A dropped connection is usually back within this time. */
const ABSENT_END_MS = 15_000;

/** A bot that has kept the table waiting this long gets answered for. */
const BOT_WATCHDOG_MS = 30_000;

/**
 * Cards to settle a debt with, cheapest loss first: bank, then loose
 * properties, then buildings, then complete sets. Everything of value when the
 * debt cannot be covered.
 */
export function choosePaymentCards(player: Player, owed: number): string[] {
  const options: { card: Card; importance: number }[] = [];
  for (const card of player.bank) options.push({ card, importance: 0 });
  for (const set of player.properties) {
    const importance = isSetComplete(set) ? 3 : 1;
    for (const card of set.cards) options.push({ card, importance });
    if (set.house) options.push({ card: set.house, importance: 2 });
    if (set.hotel) options.push({ card: set.hotel, importance: 2 });
  }

  const chosen: string[] = [];
  let paid = 0;
  for (const { card } of options
    .filter((o) => o.card.value > 0)
    .sort((a, b) => a.importance - b.importance || a.card.value - b.card.value)) {
    if (paid >= owed) break;
    chosen.push(card.id);
    paid += card.value;
  }
  return chosen;
}

/**
 * How much a card is worth holding on to. Its money value, except that the
 * ten-colour wildcard is worth 0M and the last thing anyone would throw away.
 */
export function keepValue(card: Card): number {
  return isRainbowWildcard(card) ? 10 : card.value;
}

export function isPaymentAction(action: PendingAction): boolean {
  return (
    action.type === "rent" ||
    action.type === "yoink" ||
    action.type === "debtCollector" ||
    action.type === "birthday"
  );
}

/**
 * Whether the target has something to choose once nobody says no: what to pay
 * with, or in No Mercy what to give away. Everything else just happens.
 */
function targetChooses(action: PendingAction): boolean {
  return (
    isPaymentAction(action) ||
    action.type === "repossession" ||
    action.type === "taxCollector"
  );
}

export class GameEngine {
  /** Where a No Mercy room plays by other rules than a house one. */
  readonly noMercy = new NoMercyRules(this);

  /**
   * Note something for the whole table to see. Never include hidden cards,
   * except under `secret`.
   */
  record(state: GameState, event: Omit<GameEvent, "id" | "at">): void {
    state.lastEventId = (state.lastEventId ?? 0) + 1;
    state.events = [
      ...(state.events ?? []),
      { id: state.lastEventId, at: Date.now(), ...event },
    ].slice(-EVENT_LIMIT);
  }

  createGame(roomCode: string): GameState {
    return {
      id: roomCode,
      players: [],
      deck: [],
      discardPile: [],
      currentPlayerIndex: 0,
      phase: GamePhase.Waiting,
      turn: null,
      winner: null,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      // Copy, don't alias: sharing one object across every room means an
      // in-place write to a room's settings silently rewrites the defaults
      // for every room created afterwards.
      settings: { ...DEFAULT_SETTINGS },
      isPublic: false,
      hostId: null,
      events: [],
      lastEventId: 0,
    };
  }

  /**
   * Change what a waiting room plays. Choosing No Mercy puts the host's own
   * rules aside; going back to house rules brings them back, unless the change
   * names other rules itself.
   */
  updateSettings(state: GameState, changes: Partial<GameSettings>): void {
    const next = { ...state.settings, ...changes };
    const max = maxPlayersFor(next);
    if (state.players.length > max) {
      throw new Error(`No Mercy is for up to ${max} players`);
    }

    if (isNoMercy(next)) {
      // While it is on, only its own settings can still be changed.
      state.houseRules ??= Object.fromEntries(
        Object.keys(NO_MERCY_SETTINGS).map((key) => [
          key,
          (isNoMercy(state.settings) ? DEFAULT_SETTINGS : next)[
            key as keyof GameSettings
          ],
        ]),
      );
      state.settings = { ...next, ...NO_MERCY_SETTINGS };
    } else {
      const chosen = Object.entries(NO_MERCY_SETTINGS).some(
        ([key, fixed]) =>
          (changes[key as keyof GameSettings] ?? fixed) !== fixed,
      );
      state.settings = chosen ? next : { ...next, ...state.houseRules };
      state.houseRules = undefined;
    }
  }

  addPlayer(
    state: GameState,
    playerName: string,
    options: { isBot?: boolean } = {},
  ): Player {
    // Finished rooms still take newcomers: the table sits on the end screen
    // until someone hits rematch, and whoever joins in the meantime should
    // be dealt into that next game.
    if (state.phase === GamePhase.Playing) {
      throw new Error("Game already started");
    }
    if (state.players.length >= maxPlayersFor(state.settings)) {
      throw new Error("Game is full");
    }
    const id = crypto.randomUUID();
    const player: Player = {
      id,
      name: playerName,
      hand: [],
      bank: [],
      properties: [],
      connected: true,
      ...(options.isBot
        ? { isBot: true }
        : { reconnectToken: crypto.randomUUID() }),
    };
    state.players.push(player);
    this.ensureHost(state);
    state.lastActivityAt = Date.now();
    return player;
  }

  /**
   * Make sure a human is running the room, keeping the current host if there
   * is one. `leaving` hands the room on even though their seat remains.
   */
  ensureHost(state: GameState, leaving?: string): void {
    const humans = state.players.filter((p) => !p.isBot);
    if (
      state.hostId !== leaving &&
      humans.some((p) => p.id === state.hostId)
    ) {
      return;
    }
    const others = humans.filter((p) => p.id !== leaving);
    const next = others.find((p) => p.connected) ?? others[0] ?? humans[0];
    state.hostId = next?.id ?? null;
  }

  /**
   * Take a player out of a game.
   *
   * Dropping out is final — there is no seat to come back to, because rejoining
   * a game in progress isn't allowed. Their cards go back to the discard pile
   * so they stay in circulation, and play carries on as long as two players
   * remain.
   */
  removePlayer(state: GameState, playerId: string): void {
    const index = state.players.findIndex((p) => p.id === playerId);
    if (index === -1) return;

    // The result is already on everyone's screen; taking a name out of the
    // standings now would rewrite what they are looking at. Mark them absent
    // all the same, so a finished public room whose players have all closed
    // their tabs stops being listed.
    if (state.phase === GamePhase.Finished) {
      state.players[index]!.connected = false;
      if (state.hostId === playerId) this.ensureHost(state, playerId);
      state.lastActivityAt = Date.now();
      return;
    }

    if (state.phase === GamePhase.Waiting) {
      state.players.splice(index, 1);
      this.ensureHost(state);
      state.lastActivityAt = Date.now();
      return;
    }

    const player = state.players[index]!;

    // Settle whatever the table was waiting on them for while they are still
    // in the roster — handlePlayerLeft looks players up by id, pays what they
    // owe out of what they were holding, hands the turn on if it was theirs,
    // and ends the game outright when it leaves one player standing.
    player.connected = false;
    this.handlePlayerLeft(state, player);

    // Only then take them out for good. Dropping out is final, so they leave
    // the roster rather than lingering as an empty seat, which also keeps them
    // off the final standings.
    state.players.splice(index, 1);
    this.ensureHost(state);
    this.discardHoldings(state, player);
    this.forgetPlayerReferences(state, playerId);

    // Everyone after them shifted down one, so the pointer has to move with
    // them to stay on the same player. handlePlayerLeft has already handed the
    // turn on if it was theirs — starting one here would deal a second hand.
    if (index < state.currentPlayerIndex) state.currentPlayerIndex--;
    state.currentPlayerIndex = state.players.length
      ? state.currentPlayerIndex % state.players.length
      : 0;

    // handlePlayerLeft ends the game when one player is left standing, but it
    // counts connected players; a table can also fall below the minimum by
    // seats being swept after a restart, with nobody connected to count.
    if (state.phase === GamePhase.Playing && state.players.length < MIN_PLAYERS) {
      this.finishGame(state, state.players[0]?.id ?? null);
      state.turn = null;
    }
    state.lastActivityAt = Date.now();
  }

  /** Return everything a departing player was holding to the discard pile. */
  private discardHoldings(state: GameState, player: Player): void {
    state.discardPile.push(...player.hand, ...player.bank);
    for (const set of player.properties) {
      state.discardPile.push(...set.cards);
      if (set.house) state.discardPile.push(set.house);
      if (set.hotel) state.discardPile.push(set.hotel);
      if (set.shack) state.discardPile.push(set.shack);
    }
    player.hand = [];
    player.bank = [];
    player.properties = [];
  }

  /**
   * Drop what is left pointing at a player who has gone, so nothing references
   * a seat that no longer exists. handlePlayerLeft has already settled their
   * obligations by this point; this only clears the leftovers.
   */
  private forgetPlayerReferences(state: GameState, playerId: string): void {
    const turn = state.turn;
    if (!turn) return;

    if (turn.pendingWildcardAssignments) {
      turn.pendingWildcardAssignments = turn.pendingWildcardAssignments.filter(
        (a) => a.playerId !== playerId,
      );
    }
    if (turn.pendingWildcardAssignment?.playerId === playerId) {
      turn.pendingWildcardAssignment = null;
    }

    const action = turn.pendingAction;
    if (!action) return;

    // Whoever played the card has gone; the action goes with them.
    if (action.sourcePlayerId === playerId) {
      turn.pendingAction = null;
      turn.phase = TurnPhase.Play;
      return;
    }

    this.setChains(
      action,
      getJustSayNoChains(action).filter(
        (c) => c.initiatorTargetId !== playerId,
      ),
    );

    this.tryResolveAction(state);
  }

  /**
   * Unblock a game someone just walked out of. The table keeps playing as
   * long as two are left; below that there's nobody to play against, so the
   * last one standing wins. Anything the game was waiting on the leaver for
   * — their turn, a response they owe — is settled here, because no socket
   * is ever going to send it.
   */
  private handlePlayerLeft(state: GameState, player: Player): void {
    const remaining = state.players.filter((p) => p.connected);
    if (remaining.length <= 1) {
      this.finishGame(state, remaining[0]?.id ?? null);
      state.turn = null;
      return;
    }

    const turn = state.turn;
    if (!turn) return;

    // A wildcard they were handed still blocks the turn until it's placed.
    for (const assignment of [...(turn.pendingWildcardAssignments ?? [])]) {
      if (assignment.playerId !== player.id) continue;
      this.autoAssignWildcard(state, assignment);
    }

    // "Waiting for responses..." never clears on its own if one of the
    // players being waited on has gone.
    const action = state.turn?.pendingAction;
    const owed =
      action &&
      getOpenResponses(action).find((o) => o.targetId === player.id);
    if (action && owed) this.settleResponse(state, action, owed);
    if (state.phase !== GamePhase.Playing) return;
    if (isNoMercy(state.settings)) this.noMercy.playerLeft(state, player);

    // Their own turn can't end itself — the timeout path only fires for
    // games with a turn timer, so without this an untimed game hangs.
    if (state.turn?.playerId === player.id) {
      state.turn.pendingAction = null;
      state.turn.pendingWildcardAssignments = [];
      state.turn.pendingWildcardAssignment = null;
      state.turn.phase = TurnPhase.Play;
      this.advanceTurn(state);
    }
  }

  /**
   * Answer one open question on behalf of whoever is holding the table up: pay
   * what is owed, or let the other side have the last word. Never throws.
   */
  private settleResponse(
    state: GameState,
    action: PendingAction,
    { targetId, chain }: OpenResponse,
  ): void {
    try {
      if (chain) {
        this.concedeChain(state, action, chain);
        return;
      }
      const target = this.getPlayer(state, targetId);
      if (isNoMercy(state.settings)) {
        this.noMercy.settle(state, action, target);
        return;
      }
      const cards = isPaymentAction(action)
        ? choosePaymentCards(target, action.amount!)
        : [];
      if (cards.length > 0) this.respondPayWithCards(state, targetId, cards);
      else this.respondAcceptAction(state, targetId);
    } catch (err) {
      console.error(`[engine] could not settle ${action.type}:`, err);
      // The table must not hang on it.
      if (!action.respondedPlayerIds.includes(targetId)) {
        action.respondedPlayerIds.push(targetId);
      }
      if (state.turn?.pendingAction === action) this.tryResolveAction(state);
    }
  }

  /** Give a sensible answer for a player the table is waiting on, if it is. */
  settleFor(state: GameState, playerId: string): void {
    const action = state.turn?.pendingAction;
    const open =
      action &&
      getOpenResponses(action).find((o) => o.responderId === playerId);
    if (action && open) this.settleResponse(state, action, open);
  }

  private setChains(action: PendingAction, chains: JustSayNoChain[]): void {
    action.justSayNoChains = chains;
    action.justSayNoChain = chains[0];
  }

  /**
   * (Re)start the clock on what one target's part of the action is waiting
   * for. Called whenever that question changes hands, so everybody gets the
   * full time for each answer.
   */
  private startResponseClock(
    state: GameState,
    action: PendingAction,
    targetId: string,
  ): void {
    if (state.settings.turnTimer <= 0) return;
    action.responseDeadlines = {
      ...action.responseDeadlines,
      [targetId]: Date.now() + state.settings.turnTimer * 1000,
    };
  }

  /**
   * The source may owe an answer to several chains but can only give one at a
   * time, so answering one starts the clock on the rest afresh.
   */
  private restartSourceClocks(state: GameState, action: PendingAction): void {
    for (const open of getOpenResponses(action)) {
      if (open.responderId === action.sourcePlayerId) {
        this.startResponseClock(state, action, open.targetId);
      }
    }
  }

  /** The player a chain is waiting on lets the other's Just Say No stand. */
  concedeChain(
    state: GameState,
    action: PendingAction,
    chain: JustSayNoChain,
  ): void {
    const targetId = chain.initiatorTargetId;
    this.setChains(
      action,
      getJustSayNoChains(action).filter((c) => c !== chain),
    );

    if (chain.targetPlayerId === targetId) {
      // The target had the last word: the action does nothing to them.
      action.respondedPlayerIds.push(targetId);
      this.restartSourceClocks(state, action);
      this.tryResolveAction(state);
    } else if (targetChooses(action)) {
      // Back to owing the money.
      this.startResponseClock(state, action, targetId);
    } else {
      this.resolveActionForPlayer(state, targetId);
    }
    state.lastActivityAt = Date.now();
  }

  startGame(state: GameState): void {
    if (state.phase !== GamePhase.Waiting) {
      throw new Error("Game already started");
    }
    if (state.players.length < MIN_PLAYERS) {
      throw new Error(`Need at least ${MIN_PLAYERS} players`);
    }

    const max = maxPlayersFor(state.settings);
    if (state.players.length > max) {
      throw new Error(`No Mercy is for up to ${max} players`);
    }

    state.deck = this.newDeck(state);
    state.phase = GamePhase.Playing;

    for (const player of state.players) {
      player.hand = state.deck.splice(0, 5);
    }
    this.dealDebtChips(state);

    this.startTurn(state);
    state.startedAt = Date.now();
    state.lastActivityAt = Date.now();
  }

  private newDeck(state: GameState): Card[] {
    return shuffleDeck(
      isNoMercy(state.settings) ? createNoMercyDeck() : createDeck(),
    );
  }

  private dealDebtChips(state: GameState): void {
    for (const player of state.players) {
      player.debtChips = isNoMercy(state.settings) ? newDebtChips() : undefined;
    }
  }

  rematchGame(state: GameState): void {
    // Remember the winner to make them go first
    const previousWinner = state.winner;

    state.deck = this.newDeck(state);
    state.discardPile = [];

    // Set the starting player to the previous winner
    if (previousWinner) {
      const winnerIndex = state.players.findIndex(
        (p) => p.id === previousWinner,
      );
      state.currentPlayerIndex = winnerIndex >= 0 ? winnerIndex : 0;
    } else {
      state.currentPlayerIndex = 0;
    }

    state.phase = GamePhase.Playing;
    state.turn = null;
    state.winner = null;
    state.gameEndedBroadcasted = false;
    // Ids keep counting, so clients never mistake a new event for an old one.
    state.events = [];

    // Players who left stay listed as disconnected so they can reclaim their
    // seat by name — but they must NOT be marked connected here, or the
    // rematch will sit waiting on a turn nobody can take.
    for (const player of state.players) {
      player.hand = [];
      player.bank = [];
      player.properties = [];
    }

    for (const player of state.players) {
      player.hand = state.deck.splice(0, 5);
    }
    this.dealDebtChips(state);

    this.startTurn(state);
    state.startedAt = Date.now();
    state.lastActivityAt = Date.now();
  }

  returnToLobby(state: GameState): void {
    state.phase = GamePhase.Waiting;
    state.deck = [];
    state.discardPile = [];
    state.turn = null;
    state.winner = null;
    state.gameEndedBroadcasted = false;
    // Ids keep counting, so clients never mistake a new event for an old one.
    state.events = [];
    state.currentPlayerIndex = 0;

    // Back in a lobby, anyone who left is just gone — they can walk back in
    // through the normal join path. Keeping them would show phantom seats
    // and count toward the player cap.
    state.players = state.players.filter((p) => p.connected);
    this.ensureHost(state);

    for (const player of state.players) {
      player.hand = [];
      player.bank = [];
      player.properties = [];
      player.debtChips = undefined;
    }

    state.lastActivityAt = Date.now();
  }

  // -- Turn management --

  private startTurn(state: GameState, skipped = 0): void {
    const player = state.players[state.currentPlayerIndex]!;

    // Skip disconnected players. Once we've been all the way around the
    // table there's nobody left to hand the turn to, so stop rather than
    // recursing until the stack blows.
    if (!player.connected) {
      if (skipped >= state.players.length - 1) {
        state.turn = null;
        return;
      }
      state.currentPlayerIndex =
        (state.currentPlayerIndex + 1) % state.players.length;
      this.startTurn(state, skipped + 1);
      return;
    }

    this.record(state, { kind: "turnStarted", actorId: player.id });
    const drawCount = player.hand.length === 0 ? 5 : state.settings.drawCardsPerTurn;
    this.drawCards(state, player, drawCount);

    state.turn = {
      playerId: player.id,
      cardsPlayed: 0,
      phase: TurnPhase.Play,
      pendingAction: null,
      pendingWildcardAssignments: [],
      pendingWildcardAssignment: null,
      rentMultiplier: 1,
      expiresAt:
        state.settings.turnTimer > 0
          ? Date.now() + state.settings.turnTimer * 1000
          : null,
      pausedTimeLeft: null,
    };
    if (isNoMercy(state.settings)) this.noMercy.startTurn(state);
    state.lastActivityAt = Date.now();
  }

  drawCards(state: GameState, player: Player, count: number): void {
    let drawn = 0;
    for (; drawn < count; drawn++) {
      if (state.deck.length === 0) {
        if (state.discardPile.length === 0) break;
        state.deck = shuffleDeck(state.discardPile);
        state.discardPile = [];
      }
      player.hand.push(state.deck.pop()!);
    }
    if (drawn > 0) {
      this.record(state, { kind: "drew", actorId: player.id, amount: drawn });
    }
  }

  /**
   * Keep the turn in step with who is actually at the table.
   *
   * A game nobody is connected to is suspended, not abandoned. This matters
   * because a restart marks every seat absent at once — that is the server
   * leaving, not the players — and a turn handed on while the room is empty
   * leaves the game with no turn at all, which nothing else recovers from.
   *
   * Runs every tick, so it heals a game whatever put it in that state: a timer
   * that ran out during the outage, a rematch dealt into an empty room, or the
   * last player finally reconnecting.
   */
  updateTurnForPresence(state: GameState): boolean {
    if (state.phase !== GamePhase.Playing) return false;

    const turn = state.turn;
    const anybodyHere = state.players.some((p) => p.connected);

    if (!anybodyHere) {
      // Nobody can answer either; expireResponses hands out fresh time once
      // somebody is back.
      if (turn?.pendingAction) turn.pendingAction.responseDeadlines = undefined;
      for (const a of turn?.pendingWildcardAssignments ?? []) a.expiresAt = null;
      if (turn?.receivedCard) turn.receivedCard.expiresAt = null;

      // Stop the clock. Running it down with nobody able to take the turn
      // hands it to one empty seat after another until there is no turn left.
      // A turn already paused for a pending action is left to that machinery.
      if (turn && turn.expiresAt !== null) {
        turn.pausedTimeLeft = Math.max(0, turn.expiresAt - Date.now());
        turn.expiresAt = null;
        return true;
      }
      return false;
    }

    if (!turn) {
      // The game lost its turn while the room was empty. Deal a fresh one to
      // whoever is back, or the game sits in Playing forever with no way in.
      this.startTurn(state);
      return state.turn !== null;
    }

    // Whoever's turn it is went away with nothing left to do but end it. Their
    // seat is still held, but the others need not wait for that.
    const owner = state.players.find((p) => p.id === turn.playerId);
    if (
      owner &&
      !owner.connected &&
      turn.phase === TurnPhase.Play &&
      turn.cardsPlayed >= state.settings.movesPerTurn &&
      this.handExcess(state, owner) === 0 &&
      Date.now() - state.lastActivityAt > ABSENT_END_MS
    ) {
      this.advanceTurn(state);
      return true;
    }

    // Somebody is back and the clock was ours to stop — start it again with
    // the time that was left, rather than expiring them on their first tick.
    if (
      turn.expiresAt === null &&
      turn.pausedTimeLeft !== null &&
      !turn.pendingAction &&
      !turn.receivedCard &&
      !turn.pendingWildcardAssignments?.length
    ) {
      turn.expiresAt = Date.now() + turn.pausedTimeLeft;
      turn.pausedTimeLeft = null;
      return true;
    }

    return false;
  }

  handleTurnTimeout(state: GameState): boolean {
    if (state.phase !== GamePhase.Playing || !state.turn) return false;

    let changed = this.unstickBots(state);
    if (this.expireResponses(state)) changed = true;

    // Re-read: settling something above may have moved the turn on.
    const turn = state.turn;
    if (
      state.phase !== GamePhase.Playing ||
      !turn?.expiresAt ||
      Date.now() < turn.expiresAt ||
      turn.phase !== TurnPhase.Play
    ) {
      return changed;
    }

    this.forceEndTurn(state);
    return true;
  }

  /** End the turn for a player who will not, discarding down for them. */
  private forceEndTurn(state: GameState): void {
    // A debt comes first, and what it was repaid with may need answers from the
    // others. The turn is still over: the clock ends it once they are in.
    if (this.noMercy.repayForThem(state)) return;

    const turn = this.getTurn(state);
    const player = this.getPlayer(state, turn.playerId);
    const excess = this.handExcess(state, player);
    if (excess > 0) {
      this.discardCards(
        state,
        player.id,
        [...player.hand]
          .sort((a, b) => keepValue(a) - keepValue(b))
          .slice(0, excess)
          .map((c) => c.id),
      );
      // Go Again moves on by itself once the hand is small enough.
      if (state.turn !== turn) return;
    }
    this.advanceTurn(state);
  }

  /** Cards held beyond the hand limit. 999 means there is no limit. */
  handExcess(state: GameState, player: Player): number {
    const max = state.settings.maxHandSize;
    return max === 999 ? 0 : Math.max(0, player.hand.length - max);
  }

  /**
   * Watchdog: bot turns run in a loop outside the engine, so a bug there would
   * freeze the table for good. Applies whatever the turn timer says, but only
   * ever answers for bots; a human who is thinking is not stuck.
   */
  private unstickBots(state: GameState): boolean {
    if (Date.now() - state.lastActivityAt <= BOT_WATCHDOG_MS) return false;

    const isBot = (id: string) =>
      state.players.some((p) => p.id === id && p.isBot);
    const stuckTurn = state.turn!;
    let changed = false;

    for (const assignment of [...(stuckTurn.pendingWildcardAssignments ?? [])]) {
      if (state.turn !== stuckTurn) return true;
      if (!isBot(assignment.playerId)) continue;
      this.autoAssignWildcard(state, assignment);
      changed = true;
    }

    if (stuckTurn.receivedCard && isBot(stuckTurn.receivedCard.playerId)) {
      this.noMercy.settleReceived(state);
      return true;
    }

    const action = stuckTurn.pendingAction;
    if (action) {
      for (const open of getOpenResponses(action)) {
        if (state.turn?.pendingAction !== action) break;
        if (!isBot(open.responderId)) continue;
        this.settleResponse(state, action, open);
        changed = true;
      }
    }

    if (
      state.phase === GamePhase.Playing &&
      state.turn === stuckTurn &&
      stuckTurn.phase === TurnPhase.Play &&
      isBot(stuckTurn.playerId)
    ) {
      this.forceEndTurn(state);
      changed = true;
    }
    return changed;
  }

  /** Answer for anyone who let their response deadline pass. */
  private expireResponses(state: GameState): boolean {
    if (state.settings.turnTimer <= 0) return false;
    if (!state.players.some((p) => p.connected)) return false;

    const now = Date.now();
    const limit = state.settings.turnTimer * 1000;
    const turn = state.turn;
    if (!turn || state.phase !== GamePhase.Playing) return false;
    let changed = false;

    for (const assignment of [...(turn.pendingWildcardAssignments ?? [])]) {
      if (state.turn !== turn) return true;
      if (!assignment.expiresAt) {
        assignment.expiresAt = now + limit;
        changed = true;
      } else if (now >= assignment.expiresAt) {
        this.autoAssignWildcard(state, assignment);
        changed = true;
      }
    }

    const received = turn.receivedCard;
    if (received) {
      if (!received.expiresAt) {
        received.expiresAt = now + limit;
        changed = true;
      } else if (now >= received.expiresAt) {
        this.noMercy.settleReceived(state);
        changed = true;
      }
    }

    const action = turn.pendingAction;
    if (!action) return changed;
    for (const open of getOpenResponses(action)) {
      if (state.turn?.pendingAction !== action) break;
      const deadline = action.responseDeadlines?.[open.targetId];
      if (deadline === undefined) {
        // Restored from a snapshot, or the room has been empty.
        this.startResponseClock(state, action, open.targetId);
        changed = true;
      } else if (now >= deadline) {
        this.settleResponse(state, action, open);
        changed = true;
      }
    }
    return changed;
  }

  /** Place a wildcard for an owner who isn't going to, or drop the question. */
  private autoAssignWildcard(
    state: GameState,
    assignment: PendingWildcardAssignment,
  ): void {
    try {
      this.assignReceivedWildcard(
        state,
        assignment.playerId,
        assignment.cardId,
        assignment.availableColors[0]!,
      );
    } catch (err) {
      console.error("[engine] could not place a wildcard:", err);
      const turn = state.turn;
      if (!turn) return;
      turn.pendingWildcardAssignments = (
        turn.pendingWildcardAssignments ?? []
      ).filter((a) => a !== assignment);
      this.resumeTurn(state);
    }
  }

  endTurn(state: GameState, playerId: string): void {
    this.assertCurrentPlayer(state, playerId);
    const turn = this.getTurn(state);
    if (turn.phase === TurnPhase.ActionPending) {
      throw new Error("Cannot end turn while an action is pending");
    }
    this.noMercy.assertDebtsPaid(state);

    const player = this.getPlayer(state, playerId);
    const maxHand = state.settings.maxHandSize;
    // Skip hand size check if unlimited (999 = unlimited)
    if (maxHand !== 999 && player.hand.length > maxHand) {
      throw new Error(`Must discard down to ${maxHand} cards first`);
    }

    this.advanceTurn(state);
  }

  advanceTurn(state: GameState): void {
    if (
      state.turn?.goAgain &&
      state.players[state.currentPlayerIndex]?.connected
    ) {
      this.startTurn(state);
      return;
    }
    state.currentPlayerIndex =
      (state.currentPlayerIndex + 1) % state.players.length;
    this.startTurn(state);
  }

  /** Discard down to the hand limit; there is no other reason to discard. */
  discardCards(state: GameState, playerId: string, cardIds: string[]): void {
    this.assertCurrentPlayer(state, playerId);
    if (this.getTurn(state).phase !== TurnPhase.Play) {
      throw new Error("Must resolve pending action first");
    }
    const player = this.getPlayer(state, playerId);
    const excess = this.handExcess(state, player);
    if (excess === 0) {
      throw new Error("You can only discard when over the hand limit");
    }
    if (cardIds.length > excess || new Set(cardIds).size !== cardIds.length) {
      throw new Error(`You only need to discard ${excess}`);
    }
    for (const cardId of cardIds) {
      if (!player.hand.some((c) => c.id === cardId)) {
        throw new Error(`Card ${cardId} not in hand`);
      }
    }

    const cards = cardIds.map((id) => this.removeFromHand(player, id));
    state.discardPile.push(...cards);
    this.record(state, { kind: "discarded", actorId: playerId, cards });
    this.noMercy.goAgainIfReady(state);
    state.lastActivityAt = Date.now();
  }

  // -- Playing cards --

  playCardToBank(state: GameState, playerId: string, cardId: string): void {
    this.assertCurrentPlayer(state, playerId);
    this.assertCanPlay(state);

    const player = this.getPlayer(state, playerId);
    const card = player.hand.find((c) => c.id === cardId);
    if (!card) throw new Error(`Card ${cardId} not in hand`);

    if (
      card.type === CardType.Property ||
      card.type === CardType.PropertyWildcard
    ) {
      throw new Error("Property cards cannot be placed in the bank");
    }

    this.removeFromHand(player, cardId);
    player.bank.push(card);
    this.record(state, { kind: "banked", actorId: playerId, cards: [card] });
    this.incrementPlays(state);
    state.lastActivityAt = Date.now();
  }

  playCardToProperty(
    state: GameState,
    playerId: string,
    cardId: string,
    asColor: PropertyColor | null,
    groupWithUnassigned?: boolean,
    createNewSet?: boolean,
  ): void {
    this.assertCurrentPlayer(state, playerId);
    this.assertCanPlay(state);

    const player = this.getPlayer(state, playerId);
    const card = player.hand.find((c) => c.id === cardId);
    if (!card) throw new Error(`Card ${cardId} not in hand`);

    if (
      card.type !== CardType.Property &&
      card.type !== CardType.PropertyWildcard
    ) {
      throw new Error("Only property cards can be played to the property area");
    }

    if (isNoMercy(state.settings)) {
      const color = this.noMercy.playProperty(player, card, asColor);
      this.record(state, {
        kind: "played",
        actorId: playerId,
        cards: [card],
        color,
      });
      this.incrementPlays(state);
      this.checkWin(state, player);
      state.lastActivityAt = Date.now();
      return;
    }

    // Validate color BEFORE removing from hand so the card isn't lost on error
    if (asColor !== null && asColor !== PropertyColor.Unassigned) {
      if (card.colors && !card.colors.includes(asColor)) {
        throw new Error(`Card cannot be played as ${asColor}`);
      }
    } else {
      // Null/Unassigned color only allowed for multi-color wildcards (more than 2 colors)
      if (card.type !== CardType.PropertyWildcard) {
        throw new Error("Only wildcards can be played without a color");
      }
      if (!card.colors || card.colors.length <= 2) {
        throw new Error(
          "Only multi-color wildcards can be placed in unassigned stack",
        );
      }
      if (state.settings.wildcardFlipCountsAsMove) {
        throw new Error(
          "Rainbow sets are disabled when wildcard flips count as moves",
        );
      }
    }

    this.removeFromHand(player, cardId);

    this.addPropertyToPlayer(
      player,
      card,
      asColor,
      groupWithUnassigned,
      createNewSet,
    );
    this.record(state, {
      kind: "played",
      actorId: playerId,
      cards: [card],
      color: asColor ?? PropertyColor.Unassigned,
    });
    this.incrementPlays(state);
    this.checkWin(state, player);
    state.lastActivityAt = Date.now();
  }

  playActionCard(
    state: GameState,
    playerId: string,
    payload: PlayActionPayload,
  ): void {
    this.assertCurrentPlayer(state, playerId);

    this.assertCanPlay(state);

    const player = this.getPlayer(state, playerId);
    const card = player.hand.find((c) => c.id === payload.cardId);
    if (!card) throw new Error(`Card ${payload.cardId} not in hand`);

    if (isNoMercy(state.settings)) {
      this.noMercy.play(state, player, card, payload);
      return;
    }

    // Validate card type BEFORE removing from hand so the card isn't
    // lost if the type doesn't match or a downstream check fails.
    const expectedType: Record<string, CardType> = {
      passGo: CardType.PassGo,
      slyDeal: CardType.SlyDeal,
      forceDeal: CardType.ForceDeal,
      dealBreaker: CardType.DealBreaker,
      debtCollector: CardType.DebtCollector,
      birthday: CardType.Birthday,
      rentDual: CardType.RentDual,
      rentWild: CardType.RentWild,
      doubleTheRent: CardType.DoubleTheRent,
      house: CardType.House,
      hotel: CardType.Hotel,
    };
    const expected = expectedType[payload.action];
    if (!expected) throw new Error("Unknown action");
    this.assertCardType(card, expected);

    // Pre-validate action-specific conditions BEFORE removing from hand
    // so the card isn't lost if a downstream check fails.
    if ("targetPlayerId" in payload) {
      if (payload.targetPlayerId === playerId) {
        throw new Error("You cannot target yourself");
      }
      this.getPlayer(state, payload.targetPlayerId);
    }

    if (payload.action === "slyDeal") {
      const target = this.getPlayer(state, payload.targetPlayerId);
      if (!this.findPropertyOnTable(target, payload.targetCardId)) {
        throw new Error("Target card not found on table");
      }
      if (this.isCardInCompleteSet(target, payload.targetCardId)) {
        throw new Error("Cannot steal from a complete set");
      }
    }

    // Doubling nothing would just throw the card away, so there has to be a
    // rent card that can follow it, and a play left to follow it with.
    if (payload.action === "doubleTheRent") {
      if (
        this.getTurn(state).cardsPlayed + 1 >= state.settings.movesPerTurn ||
        !player.hand.some((c) => this.canChargeRent(player, c))
      ) {
        throw new Error(
          "Double the Rent needs a rent card you can play right after it",
        );
      }
    }

    if (payload.action === "rentDual") {
      if (!card.colors?.includes(payload.color)) {
        throw new Error("Rent card does not match that color");
      }
      if (this.calculateRent(player, payload.color) === 0) {
        throw new Error("You have no properties of that color");
      }
    }

    if (payload.action === "rentWild") {
      if (this.calculateRent(player, payload.color) === 0) {
        throw new Error("You have no properties of that color");
      }
    }

    if (payload.action === "forceDeal") {
      const target = this.getPlayer(state, payload.targetPlayerId);
      const myCard = this.findPropertyOnTable(player, payload.myCardId);
      if (!myCard) throw new Error("Your card not found on table");
      if (this.isCardInCompleteSet(player, payload.myCardId)) {
        throw new Error("Cannot trade from a complete set");
      }
      const targetCard = this.findPropertyOnTable(target, payload.targetCardId);
      if (!targetCard) throw new Error("Target card not found on table");
      if (this.isCardInCompleteSet(target, payload.targetCardId)) {
        throw new Error("Cannot take from a complete set");
      }
    }

    if (payload.action === "dealBreaker") {
      const target = this.getPlayer(state, payload.targetPlayerId);
      const set = target.properties.find(
        (s) => s.color === payload.targetSetColor && isSetComplete(s),
      );
      if (!set) {
        throw new Error("Target does not have a complete set of that color");
      }
    }

    if (payload.action === "house" || payload.action === "hotel") {
      const setColor = payload.setColor;
      if (
        setColor === PropertyColor.Railroad ||
        setColor === PropertyColor.Utility
      ) {
        throw new Error(
          `Cannot place ${payload.action === "house" ? "houses" : "hotels"} on Railroad or Utility`,
        );
      }
      const set = player.properties.find(
        (s) => s.color === setColor && isSetComplete(s),
      );
      if (!set) throw new Error("Set is not complete");
      if (payload.action === "house") {
        if (set.house) throw new Error("Set already has a house");
      } else {
        if (state.settings.requireHouseBeforeHotel && !set.house)
          throw new Error("Must have a house before placing a hotel");
        if (set.hotel) throw new Error("Set already has a hotel");
      }
    }

    this.removeFromHand(player, payload.cardId);
    this.record(state, {
      kind: "played",
      actorId: playerId,
      cards: [card],
      targetId: "targetPlayerId" in payload ? payload.targetPlayerId : undefined,
      color:
        "color" in payload
          ? payload.color
          : "setColor" in payload
            ? payload.setColor
            : undefined,
    });

    switch (payload.action) {
      case "passGo":
        state.discardPile.push(card);
        this.drawCards(state, player, 2);
        this.incrementPlays(state);
        break;

      case "slyDeal":
        this.executeSlyDeal(
          state,
          player,
          card,
          payload.targetPlayerId,
          payload.targetCardId,
        );
        break;

      case "forceDeal":
        this.executeForceDeal(
          state,
          player,
          card,
          payload.myCardId,
          payload.targetPlayerId,
          payload.targetCardId,
        );
        break;

      case "dealBreaker":
        this.executeDealBreaker(
          state,
          player,
          card,
          payload.targetPlayerId,
          payload.targetSetColor,
        );
        break;

      case "debtCollector":
        this.executeDebtCollector(state, player, card, payload.targetPlayerId);
        break;

      case "birthday":
        this.executeBirthday(state, player, card);
        break;

      case "rentDual":
        this.executeRentDual(state, player, card, payload.color);
        break;

      case "rentWild":
        this.executeRentWild(
          state,
          player,
          card,
          payload.color,
          payload.targetPlayerId,
        );
        break;

      case "doubleTheRent":
        this.executeDoubleTheRent(state, player, card);
        break;

      case "house":
        this.executeHouse(state, player, card, payload.setColor);
        break;

      case "hotel":
        this.executeHotel(state, player, card, payload.setColor);
        break;

      default:
        throw new Error("Unknown action");
    }

    state.lastActivityAt = Date.now();
  }

  // -- Action implementations --

  private executeSlyDeal(
    state: GameState,
    player: Player,
    card: Card,
    targetPlayerId: string,
    targetCardId: string,
  ): void {
    const target = this.getPlayer(state, targetPlayerId);
    this.setPendingAction(state, card, {
      type: "slyDeal",
      sourcePlayerId: player.id,
      targetPlayerIds: [targetPlayerId],
      respondedPlayerIds: [],
      selectedCards: { targetCardId },
    });
  }

  private executeForceDeal(
    state: GameState,
    player: Player,
    card: Card,
    myCardId: string,
    targetPlayerId: string,
    targetCardId: string,
  ): void {
    const target = this.getPlayer(state, targetPlayerId);

    const myCard = this.findPropertyOnTable(player, myCardId);
    if (!myCard) throw new Error("Your card not found on table");
    if (this.isCardInCompleteSet(player, myCardId)) {
      throw new Error("Cannot trade from a complete set");
    }

    const targetCard = this.findPropertyOnTable(target, targetCardId);
    if (!targetCard) throw new Error("Target card not found on table");
    if (this.isCardInCompleteSet(target, targetCardId)) {
      throw new Error("Cannot take from a complete set");
    }

    this.setPendingAction(state, card, {
      type: "forceDeal",
      sourcePlayerId: player.id,
      targetPlayerIds: [targetPlayerId],
      respondedPlayerIds: [],
      selectedCards: { sourceCardId: myCardId, targetCardId },
    });
  }

  private executeDealBreaker(
    state: GameState,
    player: Player,
    card: Card,
    targetPlayerId: string,
    targetSetColor: PropertyColor,
  ): void {
    const target = this.getPlayer(state, targetPlayerId);
    const set = target.properties.find(
      (s) => s.color === targetSetColor && isSetComplete(s),
    );
    if (!set)
      throw new Error("Target does not have a complete set of that color");

    this.setPendingAction(state, card, {
      type: "dealBreaker",
      sourcePlayerId: player.id,
      targetPlayerIds: [targetPlayerId],
      respondedPlayerIds: [],
      selectedCards: { targetSetColor },
    });
  }

  private executeDebtCollector(
    state: GameState,
    player: Player,
    card: Card,
    targetPlayerId: string,
  ): void {
    this.record(state, {
      kind: "debtCharged",
      actorId: player.id,
      targetId: targetPlayerId,
      amount: 5,
    });
    this.setPendingAction(state, card, {
      type: "debtCollector",
      sourcePlayerId: player.id,
      targetPlayerIds: [targetPlayerId],
      respondedPlayerIds: [],
      amount: 5,
    });
  }

  private executeBirthday(state: GameState, player: Player, card: Card): void {
    const targetIds = state.players
      .filter((p) => p.id !== player.id && p.connected)
      .map((p) => p.id);

    this.record(state, { kind: "birthday", actorId: player.id, amount: 2 });
    this.setPendingAction(state, card, {
      type: "birthday",
      sourcePlayerId: player.id,
      targetPlayerIds: targetIds,
      respondedPlayerIds: [],
      amount: 2,
    });
  }

  private executeRentDual(
    state: GameState,
    player: Player,
    card: Card,
    color: PropertyColor,
  ): void {
    if (!card.colors?.includes(color)) {
      throw new Error("Rent card does not match that color");
    }

    const rentAmount = this.calculateRent(player, color);
    if (rentAmount === 0)
      throw new Error("You have no properties of that color");

    const targetIds = state.players
      .filter((p) => p.id !== player.id && p.connected)
      .map((p) => p.id);

    this.chargeRent(state, player, card, color, targetIds);
  }

  private executeRentWild(
    state: GameState,
    player: Player,
    card: Card,
    color: PropertyColor,
    targetPlayerId: string,
  ): void {
    const rentAmount = this.calculateRent(player, color);
    if (rentAmount === 0)
      throw new Error("You have no properties of that color");

    this.chargeRent(state, player, card, color, [targetPlayerId]);
  }

  private chargeRent(
    state: GameState,
    player: Player,
    card: Card,
    color: PropertyColor,
    targetPlayerIds: string[],
  ): void {
    const turn = this.getTurn(state);
    const parts = this.rentParts(player, color, turn.rentMultiplier);
    const amount = this.calculateRent(player, color) * turn.rentMultiplier;
    // The multiplier is spent now, before anything can end the turn.
    turn.rentMultiplier = 1;
    this.record(state, {
      kind: "rentCharged",
      actorId: player.id,
      targetId: card.type === CardType.RentWild ? targetPlayerIds[0] : undefined,
      color,
      amount,
      parts,
    });
    this.setPendingAction(state, card, {
      type: "rent",
      sourcePlayerId: player.id,
      targetPlayerIds,
      respondedPlayerIds: [],
      amount,
      color,
      parts,
    });
  }

  private executeDoubleTheRent(
    state: GameState,
    player: Player,
    card: Card,
  ): void {
    const turn = this.getTurn(state);

    // Double the rent multiplier (can stack: 1 -> 2 -> 4)
    turn.rentMultiplier *= 2;

    state.discardPile.push(card);
    this.incrementPlays(state);
  }

  private executeHouse(
    state: GameState,
    player: Player,
    card: Card,
    setColor: PropertyColor,
  ): void {
    if (
      setColor === PropertyColor.Railroad ||
      setColor === PropertyColor.Utility
    ) {
      throw new Error("Cannot place houses on Railroad or Utility");
    }

    const set = player.properties.find(
      (s) => s.color === setColor && isSetComplete(s),
    );
    if (!set) throw new Error("Set is not complete");
    if (set.house) throw new Error("Set already has a house");

    set.house = card;
    this.incrementPlays(state);
  }

  private executeHotel(
    state: GameState,
    player: Player,
    card: Card,
    setColor: PropertyColor,
  ): void {
    if (
      setColor === PropertyColor.Railroad ||
      setColor === PropertyColor.Utility
    ) {
      throw new Error("Cannot place hotels on Railroad or Utility");
    }

    const set = player.properties.find(
      (s) => s.color === setColor && isSetComplete(s),
    );
    if (!set) throw new Error("Set is not complete");
    if (state.settings.requireHouseBeforeHotel && !set.house) throw new Error("Must have a house before placing a hotel");
    if (set.hotel) throw new Error("Set already has a hotel");

    set.hotel = card;
    this.incrementPlays(state);
  }

  // -- Pending action responses --

  respondJustSayNo(state: GameState, playerId: string): void {
    this.assertNotOver(state);
    const turn = this.getTurn(state);
    const action = turn.pendingAction;
    if (!action) throw new Error("No pending action");

    const player = this.getPlayer(state, playerId);
    // Everybody has their own exchange with the source, so the only question
    // is whether something is waiting on this player.
    const open = this.assertAwaited(action, playerId);

    const jsnIndex = player.hand.findIndex(
      (c) => c.type === CardType.JustSayNo,
    );
    if (jsnIndex === -1) throw new Error("No Just Say No card in hand");
    if (isNoMercy(state.settings)) this.noMercy.assertCanSayNo(state, playerId);

    const [jsnCard] = player.hand.splice(jsnIndex, 1);
    state.discardPile.push(jsnCard!);
    this.record(state, {
      kind: "justSayNo",
      actorId: playerId,
      targetId:
        playerId === action.sourcePlayerId
          ? open.targetId
          : action.sourcePlayerId,
      cards: [jsnCard!],
    });

    const chains = getJustSayNoChains(action);
    if (!open.chain) {
      this.setChains(action, [
        ...chains,
        { targetPlayerId: playerId, initiatorTargetId: playerId, depth: 1 },
      ]);
    } else {
      open.chain.depth++;
      open.chain.targetPlayerId = playerId;
      // Once the source has countered a demand for money, the target is simply
      // back to owing it, so skip a redundant "accept or say no" step: the
      // payment prompt offers Just Say No as well.
      this.setChains(
        action,
        targetChooses(action) && open.chain.depth % 2 === 0
          ? chains.filter((c) => c !== open.chain)
          : chains,
      );
    }

    this.startResponseClock(state, action, open.targetId);
    if (playerId === action.sourcePlayerId) {
      this.restartSourceClocks(state, action);
    }
    if (isNoMercy(state.settings)) {
      this.noMercy.saidNo(state, playerId);
      this.noMercy.concedeHopeless(state, action);
    }
    state.lastActivityAt = Date.now();
  }

  /** The question the table is waiting on this player for. Throws if none. */
  assertAwaited(action: PendingAction, playerId: string): OpenResponse {
    const open = getOpenResponses(action).find(
      (o) => o.responderId === playerId,
    );
    if (open) return open;

    const chains = getJustSayNoChains(action);
    if (chains.some((c) => c.targetPlayerId === playerId)) {
      throw new Error(
        "Waiting for the other player to respond to your Just Say No",
      );
    }
    if (chains.length > 0) {
      throw new Error("You are not involved in this Just Say No chain");
    }
    if (action.respondedPlayerIds.includes(playerId)) {
      throw new Error("Already responded");
    }
    throw new Error("You are not a target of this action");
  }

  respondAcceptAction(state: GameState, playerId: string): void {
    this.assertNotOver(state);
    const turn = this.getTurn(state);
    const action = turn.pendingAction;
    if (!action) throw new Error("No pending action");

    const open = this.assertAwaited(action, playerId);
    if (open.chain) {
      this.concedeChain(state, action, open.chain);
      return;
    }

    if (isNoMercy(state.settings)) {
      this.noMercy.accept(state, action, this.getPlayer(state, playerId));
      return;
    }

    if (
      isPaymentAction(action) &&
      this.totalTableValue(this.getPlayer(state, playerId)) > 0
    ) {
      throw new Error("You must pay with the cards you have on the table");
    }

    this.resolveActionForPlayer(state, playerId);
    state.lastActivityAt = Date.now();
  }

  respondPayWithCards(
    state: GameState,
    payerId: string,
    cardIds: string[],
  ): void {
    this.assertNotOver(state);
    const turn = this.getTurn(state);
    const action = turn.pendingAction;
    if (!action || !action.amount) throw new Error("No pending payment");
    if (!action.targetPlayerIds.includes(payerId)) {
      throw new Error("You are not a target of this action");
    }
    if (action.respondedPlayerIds.includes(payerId)) {
      throw new Error("Already responded");
    }
    if (
      getJustSayNoChains(action).some((c) => c.initiatorTargetId === payerId)
    ) {
      throw new Error("Finish the Just Say No exchange first");
    }
    if (new Set(cardIds).size !== cardIds.length) {
      throw new Error("The same card cannot be paid twice");
    }

    const payer = this.getPlayer(state, payerId);
    if (isNoMercy(state.settings)) {
      this.noMercy.pay(state, action, payer, cardIds);
      return;
    }
    const source = this.getPlayer(state, action.sourcePlayerId);

    const totalTableBefore = this.totalTableValue(payer);

    if (cardIds.length === 0 && totalTableBefore > 0) {
      throw new Error(
        "You must pay with at least some cards if you have assets on the table",
      );
    }

    // Pre-validate: compute total payment and check all cards exist
    // BEFORE moving anything, so cards aren't lost on error
    let totalPaid = 0;
    const cardsToTransfer: Card[] = [];
    for (const cardId of cardIds) {
      const card = this.findCardOnTable(payer, cardId);
      if (!card) throw new Error(`Card ${cardId} not found on table`);
      totalPaid += card.value;
      cardsToTransfer.push(card);
    }

    // Calculate remaining table value after these cards are removed
    const remainingTableValue = this.totalTableValue(payer) - totalPaid;
    if (totalPaid < action.amount && remainingTableValue > 0) {
      throw new Error("You must pay more — you still have assets on the table");
    }

    this.recordPayment(state, action, payerId, cardsToTransfer);

    // Validation passed — now transfer cards
    for (const card of cardsToTransfer) {
      this.removeCardFromTable(payer, card.id);

      if (
        card.type === CardType.Property ||
        card.type === CardType.PropertyWildcard
      ) {
        if (
          card.type === CardType.PropertyWildcard &&
          card.colors &&
          card.colors.length > 1
        ) {
          // Always prompt the receiver to choose a color for wildcards.
          // They can pick "I'll decide later" to keep it unassigned.
          this.queueWildcardAssignment(state, source.id, card);
        } else {
          const color = card.colors?.[0] ?? PropertyColor.Brown;
          this.addPropertyToPlayer(source, card, color);
        }
      } else {
        source.bank.push(card);
      }
    }

    action.respondedPlayerIds.push(payerId);
    this.checkWin(state, source);
    this.tryResolveAction(state);
    state.lastActivityAt = Date.now();
  }

  recordPayment(
    state: GameState,
    action: PendingAction,
    payerId: string,
    cards: Card[],
    { debt = false, along = [] }: { debt?: boolean; along?: Card[] } = {},
  ): void {
    this.record(state, {
      kind: "payment",
      actorId: payerId,
      targetId: action.sourcePlayerId,
      cards,
      amount: cards.reduce((sum, card) => sum + card.value, 0),
      owed: action.amount,
      reason: action.type as GameEvent["reason"],
      ...(debt ? { debt } : {}),
      ...(along.length ? { along } : {}),
    });
  }

  resolveActionForPlayer(state: GameState, playerId: string): void {
    const turn = this.getTurn(state);
    const action = turn.pendingAction;
    if (!action) throw new Error("No pending action");

    if (isNoMercy(state.settings)) {
      this.noMercy.resolve(state, action, this.getPlayer(state, playerId));
      return;
    }

    switch (action.type) {
      case "slyDeal": {
        const source = this.getPlayer(state, action.sourcePlayerId);
        const target = this.getPlayer(state, playerId);
        const targetCardId = action.selectedCards?.targetCardId;
        if (!targetCardId) throw new Error("No target card selected");

        if (this.isCardInCompleteSet(target, targetCardId)) {
          throw new Error("Cannot steal from a complete set");
        }

        const card = this.removePropertyFromPlayer(target, targetCardId);
        this.record(state, {
          kind: "slyDeal",
          actorId: source.id,
          targetId: target.id,
          cards: [card],
        });

        // Check if it's a wildcard - if so, create pending assignment
        if (
          card.type === CardType.PropertyWildcard &&
          card.colors &&
          card.colors.length > 1
        ) {
          this.queueWildcardAssignment(state, source.id, card);
        } else {
          // Regular property or single-color wildcard
          const color = card.colors?.[0] ?? PropertyColor.Brown;
          this.addPropertyToPlayer(source, card, color);
        }

        this.checkWin(state, source);
        break;
      }

      case "forceDeal": {
        const source = this.getPlayer(state, action.sourcePlayerId);
        const target = this.getPlayer(state, playerId);
        const sourceCardId = action.selectedCards?.sourceCardId;
        const targetCardId = action.selectedCards?.targetCardId;
        if (!sourceCardId || !targetCardId)
          throw new Error("Missing card selections");

        // Remove cards from both players
        const sourceCard = this.removePropertyFromPlayer(source, sourceCardId);
        const targetCard = this.removePropertyFromPlayer(target, targetCardId);
        this.record(state, {
          kind: "forceDeal",
          actorId: source.id,
          targetId: target.id,
          cards: [targetCard, sourceCard],
        });

        // Handle target receiving source's card (might be wildcard)
        if (
          targetCard.type === CardType.PropertyWildcard &&
          targetCard.colors &&
          targetCard.colors.length > 1
        ) {
          this.queueWildcardAssignment(state, source.id, targetCard);
        } else {
          const targetColor = targetCard.colors?.[0] ?? PropertyColor.Brown;
          this.addPropertyToPlayer(source, targetCard, targetColor);
        }

        // Handle source receiving target's card (might be wildcard)
        if (
          sourceCard.type === CardType.PropertyWildcard &&
          sourceCard.colors &&
          sourceCard.colors.length > 1
        ) {
          this.queueWildcardAssignment(state, target.id, sourceCard);
        } else {
          const sourceColor = sourceCard.colors?.[0] ?? PropertyColor.Brown;
          this.addPropertyToPlayer(target, sourceCard, sourceColor);
        }

        // Check for wins
        this.checkWin(state, source);
        this.checkWin(state, target);
        break;
      }

      case "dealBreaker": {
        const source = this.getPlayer(state, action.sourcePlayerId);
        const target = this.getPlayer(state, playerId);
        const setColor = action.selectedCards?.targetSetColor;
        if (!setColor) throw new Error("No target set color");

        const setIdx = target.properties.findIndex(
          (s) => s.color === setColor && isSetComplete(s),
        );
        if (setIdx === -1) throw new Error("Target set not found");

        const [set] = target.properties.splice(setIdx, 1);
        source.properties.push(set!);
        this.record(state, {
          kind: "dealBreaker",
          actorId: source.id,
          targetId: target.id,
          cards: [set!.house, set!.hotel].reduce<Card[]>(
            (all, building) => (building ? [...all, building] : all),
            [...set!.cards],
          ),
          color: set!.color,
        });
        this.checkWin(state, source);
        break;
      }

      default:
        // Accepting a demand for money: there was nothing to pay with.
        this.recordPayment(state, action, playerId, []);
        break;
    }

    action.respondedPlayerIds.push(playerId);
    this.tryResolveAction(state);
  }

  tryResolveAction(state: GameState): void {
    const turn = this.getTurn(state);
    const action = turn.pendingAction;
    // Responding to an action can resolve it as a side effect, so callers
    // can reach here with nothing left to resolve. That's a no-op, not an
    // error — this used to assert non-null and take the process down.
    if (!action) return;

    const allResponded = action.targetPlayerIds.every((id) =>
      action.respondedPlayerIds.includes(id),
    );

    if (allResponded) {
      turn.pendingAction = null;
      this.resumeTurn(state);
    }
  }

  /** Hand the turn back to its player once nothing is outstanding. */
  resumeTurn(state: GameState): void {
    const turn = this.getTurn(state);
    const assignments = turn.pendingWildcardAssignments ?? [];
    // Keep the legacy single-assignment field in step.
    turn.pendingWildcardAssignment = assignments[0] ?? null;
    if (turn.pendingAction || turn.receivedCard || assignments.length > 0) {
      return;
    }

    turn.phase = TurnPhase.Play;
    if (state.settings.turnTimer > 0 && turn.pausedTimeLeft !== null) {
      turn.expiresAt = Date.now() + turn.pausedTimeLeft;
      turn.pausedTimeLeft = null;
    }
    // With no plays left the turn still waits for its player to end it.
  }

  queueWildcardAssignment(
    state: GameState,
    playerId: string,
    card: Card,
  ): void {
    const turn = this.getTurn(state);
    const player = this.getPlayer(state, playerId);

    // Place in unassigned temporarily
    this.addPropertyToPlayer(player, card, PropertyColor.Unassigned);

    const assignment: PendingWildcardAssignment = {
      playerId,
      cardId: card.id,
      availableColors: this.getAvailableColorsForWildcard(state, player, card),
      expiresAt:
        state.settings.turnTimer > 0
          ? Date.now() + state.settings.turnTimer * 1000
          : null,
    };

    if (!turn.pendingWildcardAssignments) {
      turn.pendingWildcardAssignments = [];
    }
    turn.pendingWildcardAssignments.push(assignment);

    // Set the legacy property to the first one for backwards compatibility
    turn.pendingWildcardAssignment = turn.pendingWildcardAssignments[0]!;

    this.pauseTurn(state);
  }

  /** The table waits for an answer: no plays, and the turn's clock stops. */
  pauseTurn(state: GameState): void {
    const turn = this.getTurn(state);
    turn.phase = TurnPhase.ActionPending;
    if (state.settings.turnTimer > 0 && turn.expiresAt) {
      turn.pausedTimeLeft = Math.max(0, turn.expiresAt - Date.now());
      turn.expiresAt = null;
    }
  }

  // -- Rearrange properties --

  rearrangeProperty(
    state: GameState,
    playerId: string,
    cardId: string,
    toColor: PropertyColor,
    createNewSet?: boolean,
  ): void {
    this.assertCurrentPlayer(state, playerId);
    const player = this.getPlayer(state, playerId);

    if (isNoMercy(state.settings)) {
      this.noMercy.recolor(state, player, cardId, toColor);
      this.checkWin(state, player);
      state.lastActivityAt = Date.now();
      return;
    }

    // Find the card's current color before removing it
    let currentColor = PropertyColor.Unassigned;
    for (const set of player.properties) {
      if (set.cards.some((c) => c.id === cardId)) {
        currentColor = set.color;
        break;
      }
    }

    // Find the card on the table without removing it yet
    const card = this.findPropertyOnTable(player, cardId);
    if (!card) throw new Error("Card not found on table");

    // Validate BEFORE removing so the card isn't lost on error
    if (card.type !== CardType.PropertyWildcard) {
      throw new Error("Only wildcards can be rearranged");
    }
    if (
      !card.colors?.includes(toColor) &&
      toColor !== PropertyColor.Unassigned
    ) {
      throw new Error("Card cannot be used for that color");
    }

    if (
      toColor === PropertyColor.Unassigned &&
      state.settings.wildcardFlipCountsAsMove
    ) {
      throw new Error(
        "Rainbow sets are disabled when wildcard flips count as moves",
      );
    }

    // Where a flip costs a play, there has to be one left to pay with.
    if (
      state.settings.wildcardFlipCountsAsMove &&
      currentColor !== PropertyColor.Unassigned &&
      this.getTurn(state).phase === TurnPhase.Play &&
      this.getTurn(state).cardsPlayed >= state.settings.movesPerTurn
    ) {
      throw new Error("Already played maximum cards this turn");
    }

    // Now safe to remove and re-add
    this.removePropertyFromPlayer(player, cardId);
    this.addPropertyToPlayer(player, card, toColor, false, createNewSet);

    // After moving the wildcard, regroup any orphaned properties of the old color
    if (currentColor !== PropertyColor.Unassigned && currentColor !== toColor) {
      this.regroupProperties(player, currentColor);
    }

    // If setting is enabled, count this as a move (only during Play phase, not during steal/swap)
    // EXCEPTION: Moving a wildcard from the Rainbow set does not cost a move
    const turn = this.getTurn(state);
    this.checkWin(state, player);
    if (
      state.settings.wildcardFlipCountsAsMove &&
      turn.phase === TurnPhase.Play &&
      currentColor !== PropertyColor.Unassigned
    ) {
      this.incrementPlays(state);
    }

    state.lastActivityAt = Date.now();
  }

  assignReceivedWildcard(
    state: GameState,
    playerId: string,
    cardId: string,
    color: PropertyColor,
  ): void {
    this.assertNotOver(state);
    const turn = this.getTurn(state);

    // Verify there's a pending assignment for this player and card
    if (
      !turn.pendingWildcardAssignments ||
      turn.pendingWildcardAssignments.length === 0
    ) {
      throw new Error("No pending wildcard assignment");
    }

    const assignmentIndex = turn.pendingWildcardAssignments.findIndex(
      (a) => a.playerId === playerId && a.cardId === cardId,
    );

    if (assignmentIndex === -1) {
      throw new Error("Not your wildcard to assign or wrong card");
    }

    const assignment = turn.pendingWildcardAssignments[assignmentIndex]!;
    if (!assignment.availableColors.includes(color)) {
      throw new Error("Invalid color for this wildcard");
    }

    const player = this.getPlayer(state, playerId);
    const card = this.removePropertyFromPlayer(player, cardId);

    // Assign the wildcard to the selected color
    this.addPropertyToPlayer(player, card, color);
    if (isNoMercy(state.settings)) this.noMercy.tidy(player);

    // Remove this assignment
    turn.pendingWildcardAssignments.splice(assignmentIndex, 1);

    this.checkWin(state, player);
    this.resumeTurn(state);
    state.lastActivityAt = Date.now();
  }

  // -- Helpers --

  private getAvailableColorsForWildcard(
    state: GameState,
    player: Player,
    card: Card,
  ): PropertyColor[] {
    if (!card.colors) return [];
    if (isNoMercy(state.settings)) {
      return this.noMercy.colorsForWildcard(player, card);
    }

    // For dual-color wildcards, they can always be placed as either color
    if (card.colors.length <= 2) {
      return card.colors;
    }

    // Multi-color wildcards can only be placed on existing incomplete sets, plus unassigned (unless rule is active)
    const validColors = card.colors.filter(
      (c) =>
        c !== PropertyColor.Unassigned &&
        player.properties.some(
          (s) =>
            s.color === c && s.cards.length > 0 && s.cards.length < SET_SIZE[c],
        ),
    );

    // Always allow "I'll decide later" (Unassigned) so the player
    // can defer the choice.
    validColors.push(PropertyColor.Unassigned);

    // Fallback: if the only option is Unassigned (no existing sets),
    // allow them to pick any color to start a new set.
    if (validColors.length <= 1) {
      return [
        ...card.colors.filter((c) => c !== PropertyColor.Unassigned),
        PropertyColor.Unassigned,
      ];
    }

    return validColors;
  }

  getPlayer(state: GameState, playerId: string): Player {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) throw new Error("Player not found");
    return player;
  }

  getTurn(state: GameState): TurnState {
    if (!state.turn) throw new Error("No active turn");
    return state.turn;
  }

  assertNotOver(state: GameState): void {
    if (state.phase === GamePhase.Finished) throw new Error("The game is over");
  }

  assertCurrentPlayer(state: GameState, playerId: string): void {
    this.assertNotOver(state);
    const turn = this.getTurn(state);
    if (turn.playerId !== playerId) throw new Error("Not your turn");
  }

  private assertCanPlay(state: GameState): void {
    const turn = this.getTurn(state);
    if (turn.phase === TurnPhase.ActionPending) {
      throw new Error("Must resolve pending action first");
    }
    if (turn.cardsPlayed >= state.settings.movesPerTurn) {
      throw new Error("Already played maximum cards this turn");
    }
    this.noMercy.assertDebtsPaid(state);
  }

  private assertCardType(card: Card, expected: CardType): void {
    if (card.type !== expected) {
      throw new Error(`Expected ${expected} but got ${card.type}`);
    }
  }

  incrementPlays(state: GameState): void {
    state.turn!.cardsPlayed++;
  }

  removeFromHand(player: Player, cardId: string): Card {
    const idx = player.hand.findIndex((c) => c.id === cardId);
    if (idx === -1) throw new Error("Card not in hand");
    return player.hand.splice(idx, 1)[0]!;
  }

  setPendingAction(
    state: GameState,
    card: Card,
    action: PendingAction,
    playCounted = false,
  ): void {
    state.discardPile.push(card);
    if (!playCounted) this.incrementPlays(state);
    state.turn!.pendingAction = action;
    this.pauseTurn(state);
    for (const targetId of action.targetPlayerIds) {
      this.startResponseClock(state, action, targetId);
    }
    this.settleAbsentTargets(state, action);
  }

  /**
   * Answer on behalf of any target who isn't around — an action aimed at an
   * empty seat would otherwise hang the turn waiting for a reply forever.
   */
  private settleAbsentTargets(state: GameState, action: PendingAction): void {
    for (const open of getOpenResponses(action)) {
      if (state.turn?.pendingAction !== action) return;
      const target = state.players.find((p) => p.id === open.targetId);
      if (!target?.connected) this.settleResponse(state, action, open);
    }
    // A birthday with everyone else away has nobody to wait for at all.
    if (state.turn?.pendingAction === action) this.tryResolveAction(state);
  }

  addPropertyToPlayer(
    player: Player,
    card: Card,
    color: PropertyColor | null,
    groupWithUnassigned?: boolean,
    createNewSet?: boolean,
  ): void {
    // Convert null to Unassigned for wildcards
    const targetColor = color ?? PropertyColor.Unassigned;

    let set = undefined;

    if (!createNewSet) {
      set = player.properties.find(
        (s) =>
          s.color === targetColor && s.cards.length < SET_SIZE[targetColor],
      );
    }

    if (!set) {
      set = { color: targetColor, cards: [], house: null, hotel: null };
      player.properties.push(set);
    }

    set.cards.push(card);

    // Auto-assign unassigned wildcards when explicitly requested via groupWithUnassigned
    if (targetColor !== PropertyColor.Unassigned && groupWithUnassigned) {
      this.autoAssignWildcardsInSet(player, set);
    }
  }

  private autoAssignWildcardsInSet(
    player: Player,
    targetSet: PropertySet,
  ): void {
    // Find unassigned wildcards that can be assigned to this color
    const unassignedSet = player.properties.find(
      (s) => s.color === PropertyColor.Unassigned,
    );
    if (!unassignedSet || unassignedSet.cards.length === 0) return;

    const targetColor = targetSet.color;
    if (targetColor === PropertyColor.Unassigned) return;

    // Move compatible wildcards from unassigned to the target set
    const cardsToMove: Card[] = [];
    for (const card of unassignedSet.cards) {
      if (
        card.type === CardType.PropertyWildcard &&
        card.colors?.includes(targetColor)
      ) {
        if (
          targetSet.cards.length + cardsToMove.length <
          SET_SIZE[targetColor]
        ) {
          cardsToMove.push(card);
        }
      }
    }

    // Move the cards
    for (const card of cardsToMove) {
      const idx = unassignedSet.cards.findIndex((c) => c.id === card.id);
      if (idx !== -1) {
        unassignedSet.cards.splice(idx, 1);
        targetSet.cards.push(card);
      }
    }

    // Clean up empty unassigned set
    if (unassignedSet.cards.length === 0) {
      const setIdx = player.properties.findIndex(
        (s) => s.color === PropertyColor.Unassigned,
      );
      if (setIdx !== -1) {
        player.properties.splice(setIdx, 1);
      }
    }
  }

  private removePropertyFromPlayer(player: Player, cardId: string): Card {
    for (const set of player.properties) {
      const idx = set.cards.findIndex((c) => c.id === cardId);
      if (idx !== -1) {
        const [card] = set.cards.splice(idx, 1);
        // If set becomes empty, remove it. If it had house/hotel and is no longer complete, orphan them.
        if (!isSetComplete(set)) {
          if (set.house) {
            // Orphan the house — put it in a standalone property "slot"
            player.bank.push(set.house);
            set.house = null;
          }
          if (set.hotel) {
            player.bank.push(set.hotel);
            set.hotel = null;
          }
        }
        if (set.cards.length === 0) {
          player.properties = player.properties.filter((s) => s !== set);
        }
        return card!;
      }
    }
    throw new Error("Card not found in properties");
  }

  /**
   * Regroups all property sets of a given color. 
   * When a wildcard is removed from a set, orphaned properties may be left in separate sets.
   * This consolidates them into fewer sets.
   */
  private regroupProperties(player: Player, color: PropertyColor): void {
    // Find all sets of the specified color
    const setsOfColor = player.properties.filter((s) => s.color === color);
    
    if (setsOfColor.length <= 1) {
      return; // Nothing to regroup
    }

    // Collect all cards and houses/hotels from these sets
    const allCards: Card[] = [];
    const houses: Card[] = [];
    const hotels: Card[] = [];

    for (const set of setsOfColor) {
      allCards.push(...set.cards);
      if (set.house) houses.push(set.house);
      if (set.hotel) hotels.push(set.hotel);
    }

    // Remove all existing sets of this color
    player.properties = player.properties.filter((s) => s.color !== color);

    // Re-add all cards, which will naturally group them optimally
    for (const card of allCards) {
      this.addPropertyToPlayer(player, card, color, false, false);
    }

    // Re-add houses and hotels to complete sets
    const completeSets = player.properties.filter(
      (s) => s.color === color && isSetComplete(s)
    );
    
    for (const house of houses) {
      const targetSet = completeSets.find((s) => !s.house && !s.hotel);
      if (targetSet) {
        targetSet.house = house;
      } else {
        player.bank.push(house); // No valid set, return to bank
      }
    }

    for (const hotel of hotels) {
      const targetSet = completeSets.find((s) => !s.hotel);
      if (targetSet) {
        targetSet.hotel = hotel;
      } else {
        player.bank.push(hotel); // No valid set, return to bank
      }
    }
  }

  private removeCardFromTable(player: Player, cardId: string): Card {
    // Check bank
    const bankIdx = player.bank.findIndex((c) => c.id === cardId);
    if (bankIdx !== -1) {
      return player.bank.splice(bankIdx, 1)[0]!;
    }

    // Check properties
    for (const set of player.properties) {
      if (set.house?.id === cardId) {
        const card = set.house;
        set.house = null;
        return card;
      }
      if (set.hotel?.id === cardId) {
        const card = set.hotel;
        set.hotel = null;
        return card;
      }
      const idx = set.cards.findIndex((c) => c.id === cardId);
      if (idx !== -1) {
        const [card] = set.cards.splice(idx, 1);
        if (!isSetComplete(set)) {
          if (set.house) {
            player.bank.push(set.house);
            set.house = null;
          }
          if (set.hotel) {
            player.bank.push(set.hotel);
            set.hotel = null;
          }
        }
        if (set.cards.length === 0) {
          player.properties = player.properties.filter((s) => s !== set);
        }
        return card!;
      }
    }

    throw new Error("Card not found on table");
  }

  private findCardOnTable(player: Player, cardId: string): Card | null {
    // Check bank
    const bankCard = player.bank.find((c) => c.id === cardId);
    if (bankCard) return bankCard;

    // Check properties (cards, house, hotel)
    for (const set of player.properties) {
      if (set.house?.id === cardId) return set.house;
      if (set.hotel?.id === cardId) return set.hotel;
      const card = set.cards.find((c) => c.id === cardId);
      if (card) return card;
    }
    return null;
  }

  private findPropertyOnTable(player: Player, cardId: string): Card | null {
    for (const set of player.properties) {
      const card = set.cards.find((c) => c.id === cardId);
      if (card) return card;
    }
    return null;
  }

  private isCardInCompleteSet(player: Player, cardId: string): boolean {
    for (const set of player.properties) {
      if (isSetComplete(set) && set.cards.some((c) => c.id === cardId)) {
        return true;
      }
    }
    return false;
  }

  /** Whether this is a rent card its holder could collect something with. */
  canChargeRent(player: Player, card: Card): boolean {
    if (card.type !== CardType.RentDual && card.type !== CardType.RentWild) {
      return false;
    }
    return player.properties.some(
      (s) =>
        (card.type === CardType.RentWild || card.colors?.includes(s.color)) &&
        this.calculateRent(player, s.color) > 0,
    );
  }

  calculateRent(player: Player, color: PropertyColor): number {
    const { base, house = 0, hotel = 0, shack = 0 } = this.rentParts(
      player,
      color,
    );
    return base + house + hotel + shack;
  }

  /** What the rent on a colour is made of. */
  rentParts(player: Player, color: PropertyColor, times = 1): RentParts {
    const sets = player.properties.filter((s) => s.color === color);
    const cards = sets.flatMap((s) => s.cards);
    // A ten-colour wildcard has no colour of its own to charge rent for.
    if (cards.every(isRainbowWildcard)) return { base: 0 };

    const rents = RENT_VALUES[color];
    const full = cards.length >= SET_SIZE[color];
    return {
      base: rents[Math.min(cards.length, rents.length) - 1]!,
      ...(full && sets.some((s) => s.house) ? { house: 3 } : {}),
      ...(full && sets.some((s) => s.hotel) ? { hotel: 4 } : {}),
      ...(sets.some((s) => s.shack) ? { shack: SHACK_RENT } : {}),
      ...(times > 1 ? { times } : {}),
    };
  }

  private totalTableValue(player: Player): number {
    let total = 0;
    for (const card of player.bank) total += card.value;
    for (const set of player.properties) {
      for (const card of set.cards) total += card.value;
      if (set.house) total += set.house.value;
      if (set.hotel) total += set.hotel.value;
    }
    return total;
  }

  finishGame(state: GameState, winnerId: string | null): void {
    state.phase = GamePhase.Finished;
    state.winner = winnerId;
    if (winnerId) this.record(state, { kind: "won", actorId: winnerId });
    // Nobody is left owing an answer.
    if (state.turn) {
      const received = state.turn.receivedCard;
      if (received) {
        state.players
          .find((p) => p.id === received.playerId)
          ?.bank.push(received.card);
        state.turn.receivedCard = null;
      }
      state.turn.pendingAction = null;
      state.turn.pendingWildcardAssignments = [];
      state.turn.pendingWildcardAssignment = null;
    }
  }

  checkWin(state: GameState, player: Player): void {
    // The first to get there has won. A Force Deal can complete a set for
    // both sides at once; whoever played it is checked first.
    if (state.phase === GamePhase.Finished) return;

    const completeSets = player.properties.filter((s) => isSetComplete(s));

    let winCount = 0;
    if (state.settings.allowDuplicateSets) {
      winCount = completeSets.length;
    } else {
      const uniqueColors = new Set(completeSets.map((s) => s.color));
      winCount = uniqueColors.size;
    }

    if (winCount >= state.settings.setsToWin) {
      this.finishGame(state, player.id);
    }
  }

  resignPlayer(state: GameState, playerId: string): void {
    if (state.phase !== GamePhase.Playing) {
      throw new Error("Cannot resign when game is not in progress");
    }

    const player = this.getPlayer(state, playerId);
    player.connected = false;

    // Same as walking out: settle what the table was waiting on them for, pass
    // the turn on, and end the game only if fewer than two players are left.
    // Everything else they held goes back into circulation.
    this.handlePlayerLeft(state, player);
    this.discardHoldings(state, player);

    state.lastActivityAt = Date.now();
  }
}
