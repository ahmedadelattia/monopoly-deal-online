import {
  type GameState,
  type Player,
  type Card,
  CardType,
  PropertyColor,
  SET_SIZE,
  isSetComplete,
  type PendingAction,
  GamePhase,
  getOpenResponses,
  isNoMercy,
} from "../models/types.ts";
import { NoMercyBot } from "./no-mercy-bot.ts";
import { GameEngine, choosePaymentCards, keepValue } from "./game-engine.ts";

interface BotAction {
  type: "bank" | "property" | "action" | "noMercy";
  card?: Card;
  color?: PropertyColor;
  payload?: Record<string, unknown>;
  run?: () => void;
}

export class BotPlayer {
  private engine: GameEngine;
  private noMercy: NoMercyBot;

  constructor(engine: GameEngine) {
    this.engine = engine;
    this.noMercy = new NoMercyBot(engine);
  }

  /**
   * Calculate delay based on number of players (more players = shorter delay)
   * 2 players: 800-1200ms
   * 3 players: 600-1000ms
   * 4 players: 500-900ms
   * 5-6 players: 400-800ms
   */
  private getDelayForPlayerCount(
    playerCount: number,
    botSpeed: "slow" | "normal" | "fast" | "instant" = "normal",
  ): number {
    if (botSpeed === "instant") return 0;

    const baseDelay = Math.max(400, 1200 - (playerCount - 2) * 200);
    const variance = 400;
    const delay = baseDelay + Math.random() * variance;

    if (botSpeed === "slow") return delay * 2;
    if (botSpeed === "fast") return delay * 0.5;
    return delay;
  }

  async playTurnAsync(
    state: GameState,
    botPlayerId: string,
    onStateChange?: () => void,
  ): Promise<void> {
    const player = state.players.find((p) => p.id === botPlayerId);
    if (!player) return;
    if (state.turn?.playerId !== botPlayerId) return;

    const playerCount = state.players.filter((p) => p.connected).length;
    const maxPlays = state.settings.movesPerTurn;
    let plays = state.turn.cardsPlayed;

    while (
      plays < maxPlays &&
      player.hand.length > 0 &&
      state.turn?.playerId === botPlayerId &&
      state.turn.phase === "play" &&
      state.phase === GamePhase.Playing
    ) {
      const action = this.decideBestAction(state, player);
      if (!action) break;

      try {
        this.executeAction(state, botPlayerId, action);
        plays = state.turn?.cardsPlayed ?? plays + 1;

        // Notify state change and add delay between moves
        if (onStateChange) onStateChange();
        if (plays < maxPlays) {
          const delay = this.getDelayForPlayerCount(
            playerCount,
            state.settings?.botSpeed,
          );
          if (delay > 0) {
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        }
      } catch {
        break;
      }
    }

    // Go Again starts a new turn from within the discarding below; that turn
    // is for the next call to play.
    const turn = state.turn;
    while (
      state.turn === turn &&
      player.hand.length > (state.settings?.maxHandSize ?? 7) &&
      state.turn?.playerId === botPlayerId &&
      state.phase === GamePhase.Playing
    ) {
      const worst = this.findLeastValuableCard(player.hand);
      if (worst) {
        try {
          this.engine.discardCards(state, botPlayerId, [worst.id]);
          if (onStateChange) onStateChange();
          const delay = this.getDelayForPlayerCount(
            playerCount,
            state.settings?.botSpeed,
          );
          if (delay > 0) {
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        } catch {
          break;
        }
      } else break;
    }

    if (
      state.turn === turn &&
      state.turn?.playerId === botPlayerId &&
      state.turn.phase === "play" &&
      state.phase === GamePhase.Playing
    ) {
      try {
        this.engine.endTurn(state, botPlayerId);
        if (onStateChange) onStateChange();
      } catch {
        /* the turn has already moved on */
      }
    }
  }

  // Keep sync version for backward compatibility
  playTurn(state: GameState, botPlayerId: string): void {
    const player = state.players.find((p) => p.id === botPlayerId);
    if (!player) return;
    if (state.turn?.playerId !== botPlayerId) return;

    const maxPlays = state.settings.movesPerTurn;
    let plays = state.turn.cardsPlayed;

    while (
      plays < maxPlays &&
      player.hand.length > 0 &&
      state.turn?.playerId === botPlayerId &&
      state.turn.phase === "play" &&
      state.phase === GamePhase.Playing
    ) {
      const action = this.decideBestAction(state, player);
      if (!action) break;

      try {
        this.executeAction(state, botPlayerId, action);
        plays = state.turn?.cardsPlayed ?? plays + 1;
      } catch {
        break;
      }
    }

    // Go Again starts a new turn from within the discarding below; that turn
    // is for the next call to play.
    const turn = state.turn;
    while (
      state.turn === turn &&
      player.hand.length > (state.settings?.maxHandSize ?? 7) &&
      state.turn?.playerId === botPlayerId &&
      state.phase === GamePhase.Playing
    ) {
      const worst = this.findLeastValuableCard(player.hand);
      if (worst) {
        try {
          this.engine.discardCards(state, botPlayerId, [worst.id]);
        } catch {
          break;
        }
      } else break;
    }

    if (
      state.turn === turn &&
      state.turn?.playerId === botPlayerId &&
      state.turn.phase === "play" &&
      state.phase === GamePhase.Playing
    ) {
      try {
        this.engine.endTurn(state, botPlayerId);
      } catch {
        /* the turn has already moved on */
      }
    }
  }

  /** Answer whatever the table is waiting on this bot for, if anything. */
  respondToAction(state: GameState, botPlayerId: string): void {
    const action = state.turn?.pendingAction;
    if (!action) return;
    const player = state.players.find((p) => p.id === botPlayerId);
    const open = getOpenResponses(action).find(
      (r) => r.responderId === botPlayerId,
    );
    if (!player || !open) return;
    if (isNoMercy(state.settings)) {
      this.noMercy.respond(state, player, action, open);
      return;
    }

    const hasJSN = player.hand.some((c) => c.type === CardType.JustSayNo);
    const saysNo =
      hasJSN &&
      (open.chain
        ? this.shouldCounterJustSayNo(action, botPlayerId)
        : this.shouldUseJustSayNo(action, player));
    if (saysNo) this.engine.respondJustSayNo(state, botPlayerId);
    else this.engine.settleFor(state, botPlayerId);
  }

  /** No Mercy: a card just repaid to this bot is waiting to be used. */
  useReceivedCard(state: GameState, botPlayerId: string): void {
    const player = state.players.find((p) => p.id === botPlayerId);
    if (!player) return;
    try {
      this.noMercy.useReceivedCard(state, player);
    } catch (e) {
      console.error("[Bot] could not use a repaid card:", e);
      this.engine.noMercy.settleReceived(state);
    }
  }

  private decideBestAction(state: GameState, player: Player): BotAction | null {
    if (isNoMercy(state.settings)) {
      const run = this.noMercy.nextStep(state, player);
      return run && { type: "noMercy", run };
    }

    const hand = player.hand;
    if (hand.length === 0) return null;

    const propertyCards = hand.filter((c) => c.type === CardType.Property);
    for (const card of propertyCards) {
      const color = card.colors?.[0];
      if (color) {
        return { type: "property", card, color };
      }
    }

    const wildcards = hand.filter((c) => c.type === CardType.PropertyWildcard);
    for (const card of wildcards) {
      const bestColor = this.findBestColorForWildcard(state, player, card);
      if (bestColor) {
        return { type: "property", card, color: bestColor };
      }
    }

    // With nothing left to draw, bots would pass the same Pass Go cards round
    // forever and never get to anything else.
    const passGo = hand.find((c) => c.type === CardType.PassGo);
    if (passGo && state.deck.length + state.discardPile.length >= 2) {
      return {
        type: "action",
        payload: { action: "passGo", cardId: passGo.id },
      };
    }

    // Only the rent cards that would collect something
    const rentCards = hand.filter(
      (c) => this.engine.canChargeRent(player, c),
    );
    const doubleRentCards = hand.filter(
      (c) => c.type === CardType.DoubleTheRent,
    );

    // If we have both rent cards and double rent cards, and haven't used double rent yet this turn
    if (
      rentCards.length > 0 &&
      doubleRentCards.length > 0 &&
      state.turn &&
      state.turn.rentMultiplier === 1 &&
      // The rent card has to fit in this turn as well
      state.turn.cardsPlayed + 1 < state.settings.movesPerTurn
    ) {
      // Play double the rent first (can play up to 2)
      const doubleRent = doubleRentCards[0];
      return {
        type: "action",
        payload: { action: "doubleTheRent", cardId: doubleRent!.id },
      };
    }

    // Play rent cards
    for (const card of rentCards) {
      const result = this.tryPlayRent(state, player, card);
      if (result) return { type: "action", payload: result };
    }

    const birthday = hand.find((c) => c.type === CardType.Birthday);
    if (birthday) {
      return {
        type: "action",
        payload: { action: "birthday", cardId: birthday.id },
      };
    }

    const debtCollector = hand.find((c) => c.type === CardType.DebtCollector);
    if (debtCollector) {
      const richestOpponent = this.findRichestOpponent(state, player);
      if (richestOpponent) {
        return {
          type: "action",
          payload: {
            action: "debtCollector",
            cardId: debtCollector.id,
            targetPlayerId: richestOpponent.id,
          },
        };
      }
    }

    const dealBreaker = hand.find((c) => c.type === CardType.DealBreaker);
    if (dealBreaker) {
      for (const opp of state.players.filter(
        (p) => p.id !== player.id && p.connected,
      )) {
        const completeSet = opp.properties.find((s) => isSetComplete(s));
        if (completeSet) {
          return {
            type: "action",
            payload: {
              action: "dealBreaker",
              cardId: dealBreaker.id,
              targetPlayerId: opp.id,
              targetSetColor: completeSet.color,
            },
          };
        }
      }
    }

    const forceDeal = hand.find((c) => c.type === CardType.ForceDeal);
    if (forceDeal) {
      for (const opp of state.players.filter(
        (p) => p.id !== player.id && p.connected,
      )) {
        const myTradeable = player.properties
          .filter((s) => !isSetComplete(s))
          .flatMap((s) => s.cards);
        const oppTradeable = opp.properties
          .filter((s) => !isSetComplete(s))
          .flatMap((s) => s.cards);

        if (myTradeable.length > 0 && oppTradeable.length > 0) {
          const mySorted = myTradeable.sort((a, b) => a.value - b.value);
          const oppSorted = oppTradeable.sort((a, b) => b.value - a.value);

          // Find a card to give that doesn't help the opponent
          let myCardToGive = mySorted[0]!;
          for (const card of mySorted) {
            const helpsOpponent = card.colors?.some((color) =>
              opp.properties.some((s) => s.color === color && s.cards.length > 0),
            );
            if (!helpsOpponent) {
              myCardToGive = card;
              break;
            }
          }

          // Find a card to take that helps us, or just the best one
          let oppCardToTake = oppSorted[0]!;
          for (const card of oppSorted) {
            const helpsMe = card.colors?.some((color) =>
              player.properties.some((s) => s.color === color && s.cards.length > 0),
            );
            if (helpsMe) {
              oppCardToTake = card;
              break;
            }
          }

          if (
            oppCardToTake.value > myCardToGive.value ||
            player.properties.some((s) => oppCardToTake.colors?.includes(s.color))
          ) {
            return {
              type: "action",
              payload: {
                action: "forceDeal",
                cardId: forceDeal.id,
                myCardId: myCardToGive.id,
                targetPlayerId: opp.id,
                targetCardId: oppCardToTake.id,
              },
            };
          }
        }
      }
    }

    const slyDeal = hand.find((c) => c.type === CardType.SlyDeal);
    if (slyDeal) {
      for (const opp of state.players.filter(
        (p) => p.id !== player.id && p.connected,
      )) {
        const stealable = opp.properties
          .filter((s) => !isSetComplete(s))
          .flatMap((s) => s.cards);
        if (stealable.length > 0) {
          const oppSorted = stealable.sort((a, b) => b.value - a.value);
          let target = oppSorted[0]!;
          for (const card of oppSorted) {
            const helpsMe = card.colors?.some((color) =>
              player.properties.some((s) => s.color === color && s.cards.length > 0),
            );
            if (helpsMe) {
              target = card;
              break;
            }
          }
          return {
            type: "action",
            payload: {
              action: "slyDeal",
              cardId: slyDeal.id,
              targetPlayerId: opp.id,
              targetCardId: target.id,
            },
          };
        }
      }
    }

    const house = hand.find((c) => c.type === CardType.House);
    if (house) {
      const eligibleSet = player.properties.find(
        (s) =>
          isSetComplete(s) &&
          !s.house &&
          s.color !== PropertyColor.Railroad &&
          s.color !== PropertyColor.Utility,
      );
      if (eligibleSet) {
        return {
          type: "action",
          payload: {
            action: "house",
            cardId: house.id,
            setColor: eligibleSet.color,
          },
        };
      }
    }

    const hotel = hand.find((c) => c.type === CardType.Hotel);
    if (hotel) {
      const eligibleSet = player.properties.find(
        (s) =>
          isSetComplete(s) &&
          s.house &&
          !s.hotel &&
          s.color !== PropertyColor.Railroad &&
          s.color !== PropertyColor.Utility,
      );
      if (eligibleSet) {
        return {
          type: "action",
          payload: {
            action: "hotel",
            cardId: hotel.id,
            setColor: eligibleSet.color,
          },
        };
      }
    }

    // Just Say No and Deal Breaker are worth more in the hand than their 4M
    // and 5M, so they are banked only when they would be discarded otherwise.
    const canBank = (c: Card) =>
      c.type !== CardType.Property &&
      c.type !== CardType.PropertyWildcard &&
      c.value > 0;
    const isPrecious = (c: Card) =>
      c.type === CardType.JustSayNo || c.type === CardType.DealBreaker;
    const bankable =
      hand.find((c) => canBank(c) && !isPrecious(c)) ??
      (hand.length > state.settings.maxHandSize
        ? hand.find(canBank)
        : undefined);
    if (bankable) {
      return { type: "bank", card: bankable };
    }

    const remaining = hand.find((c) => c.type === CardType.Property);
    if (remaining && remaining.colors?.[0]) {
      return { type: "property", card: remaining, color: remaining.colors[0] };
    }

    return null;
  }

  private executeAction(
    state: GameState,
    botPlayerId: string,
    action: BotAction,
  ): void {
    switch (action.type) {
      case "noMercy":
        action.run!();
        break;
      case "bank":
        this.engine.playCardToBank(state, botPlayerId, action.card!.id);
        break;
      case "property":
        this.engine.playCardToProperty(
          state,
          botPlayerId,
          action.card!.id,
          action.color!,
        );
        break;
      case "action":
        this.engine.playActionCard(state, botPlayerId, action.payload as any);
        break;
    }
  }

  private findBestColorForWildcard(
    state: GameState,
    player: Player,
    card: Card,
  ): PropertyColor | null {
    const colors = card.colors ?? [];
    if (colors.length === 0) return null;

    let bestColor: PropertyColor | null = null;
    let bestProgress = -1;

    for (const color of colors) {
      const existing = player.properties
        .filter((s) => s.color === color)
        .reduce((sum, s) => sum + s.cards.length, 0);

      const needed = SET_SIZE[color];
      const progress = existing / needed;
      if (progress > bestProgress && existing < needed) {
        bestProgress = progress;
        bestColor = color;
      }
    }

    // If it's a multi-color wildcard, the bot should prefer placing it in an existing set,
    // but if it has no sets, it can place it in Unassigned (Rainbow), unless disabled
    if (
      colors.length > 2 &&
      bestProgress === 0 &&
      !state.settings.wildcardFlipCountsAsMove
    ) {
      return PropertyColor.Unassigned;
    }

    return bestColor ?? colors[0] ?? null;
  }

  private tryPlayRent(
    state: GameState,
    player: Player,
    card: Card,
  ): Record<string, unknown> | null {
    const opponents = state.players.filter(
      (p) => p.id !== player.id && p.connected,
    );
    if (opponents.length === 0) return null;

    const colors = player.properties
      .map((s) => s.color)
      .filter(
        (c) => card.type === CardType.RentWild || card.colors?.includes(c),
      )
      .map((color) => ({ color, rent: this.engine.calculateRent(player, color) }))
      .filter(({ rent }) => rent > 0)
      .sort((a, b) => b.rent - a.rent);
    const color = colors[0]?.color;
    if (!color) return null;

    if (card.type === CardType.RentDual) {
      return { action: "rentDual", cardId: card.id, color };
    }
    return {
      action: "rentWild",
      cardId: card.id,
      color,
      targetPlayerId: this.findRichestOpponent(state, player)!.id,
    };
  }

  private findRichestOpponent(state: GameState, player: Player): Player | null {
    const opponents = state.players.filter(
      (p) => p.id !== player.id && p.connected,
    );
    if (opponents.length === 0) return null;
    return opponents.sort((a, b) => {
      const aVal = a.bank.reduce((s, c) => s + c.value, 0);
      const bVal = b.bank.reduce((s, c) => s + c.value, 0);
      return bVal - aVal;
    })[0]!;
  }

  private shouldUseJustSayNo(action: PendingAction, player: Player): boolean {
    // Nothing to lose, so don't spend the card on it.
    if (action.amount && choosePaymentCards(player, action.amount).length === 0) {
      return false;
    }

    // Always use JSN for deal breaker (losing a complete set)
    if (action.type === "dealBreaker") return true;

    // Use JSN for property theft with high probability
    if (action.type === "slyDeal") {
      // 80% chance to use JSN
      return Math.random() < 0.8;
    }

    // Use JSN for property swaps if we're getting a worse deal
    if (action.type === "forceDeal") {
      // 70% chance to use JSN
      return Math.random() < 0.7;
    }

    // Use JSN for high rent amounts (>=5M)
    if (action.amount && action.amount >= 5) {
      // 60% chance to use JSN for high rent
      return Math.random() < 0.6;
    }

    // Use JSN for medium rent amounts (3-4M) sometimes
    if (action.amount && action.amount >= 3) {
      // 30% chance to use JSN for medium rent
      return Math.random() < 0.3;
    }

    return false;
  }

  private shouldCounterJustSayNo(
    action: PendingAction,
    botPlayerId: string,
  ): boolean {
    // If bot was the source (played the original action), they should counter to get what they want
    if (action.sourcePlayerId === botPlayerId) {
      // Very high chance to counter when bot was trying to do something valuable
      if (action.type === "dealBreaker") return Math.random() < 0.9; // 90% counter
      if (action.type === "slyDeal") return Math.random() < 0.8; // 80% counter
      if (action.type === "forceDeal") return Math.random() < 0.7; // 70% counter
      if (action.amount && action.amount >= 5) return Math.random() < 0.7; // 70% counter for high rent
      return Math.random() < 0.5; // 50% counter for other actions
    }

    // If bot was defending (target), less likely to counter since they already defended once
    // But still possible if it's a really valuable thing to defend
    if (action.type === "dealBreaker") return Math.random() < 0.4; // 40% chance to keep fighting
    if (action.type === "slyDeal") return Math.random() < 0.3; // 30% chance
    return Math.random() < 0.2; // 20% chance for other actions
  }

  private findLeastValuableCard(hand: Card[]): Card | null {
    if (hand.length === 0) return null;
    return [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]!;
  }
}
