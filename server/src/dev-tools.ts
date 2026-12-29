/**
 * Developer Tools for Card Injection and Game State Manipulation
 * 
 * These tools are for development and testing only.
 * They allow injecting specific cards into players' hands for testing scenarios.
 */

import type { GameState, Card, Player } from "./models/types.ts";
import { CardType, PropertyColor } from "./models/types.ts";

export interface DevTools {
  /**
   * Inject a card into a player's hand
   */
  injectCard(state: GameState, playerId: string, card: Card): void;
  
  /**
   * Create a specific card for testing
   */
  createCard(type: CardType, options?: {
    value?: number;
    name?: string;
    colors?: PropertyColor[];
  }): Card;
  
  /**
   * Give a player a complete property set
   */
  giveCompleteSet(state: GameState, playerId: string, color: PropertyColor): void;
  
  /**
   * Clear a player's hand
   */
  clearHand(state: GameState, playerId: string): void;
  
  /**
   * Set a player's money in bank
   */
  setMoney(state: GameState, playerId: string, amount: number): void;
}

class DevToolsImpl implements DevTools {
  private cardIdCounter = 0;

  injectCard(state: GameState, playerId: string, card: Card): void {
    const player = this.getPlayer(state, playerId);
    player.hand.push(card);
    console.log(`[DevTools] Injected ${card.name || card.type} into ${player.name}'s hand`);
  }

  createCard(type: CardType, options: {
    value?: number;
    name?: string;
    colors?: PropertyColor[];
  } = {}): Card {
    this.cardIdCounter++;
    
    const defaults: Record<CardType, { value: number; name: string; colors?: PropertyColor[] }> = {
      [CardType.Money]: { value: 1, name: "Money" },
      [CardType.Property]: { value: 2, name: "Property", colors: [PropertyColor.Brown] },
      [CardType.PropertyWildcard]: { value: 3, name: "Property Wildcard", colors: [PropertyColor.Red, PropertyColor.Yellow] },
      [CardType.RentDual]: { value: 1, name: "Rent (Dual)", colors: [PropertyColor.Pink, PropertyColor.Orange] },
      [CardType.RentWild]: { value: 3, name: "Rent (Wild)" },
      [CardType.PassGo]: { value: 1, name: "Pass Go" },
      [CardType.SlyDeal]: { value: 3, name: "Sly Deal" },
      [CardType.ForceDeal]: { value: 3, name: "Force Deal" },
      [CardType.DealBreaker]: { value: 5, name: "Deal Breaker" },
      [CardType.DebtCollector]: { value: 3, name: "Debt Collector" },
      [CardType.Birthday]: { value: 2, name: "It's My Birthday" },
      [CardType.JustSayNo]: { value: 4, name: "Just Say No" },
      [CardType.DoubleTheRent]: { value: 1, name: "Double the Rent" },
      [CardType.House]: { value: 3, name: "House" },
      [CardType.Hotel]: { value: 4, name: "Hotel" },
      [CardType.DoubleRentDual]: { value: 1, name: "Double Rent (Dual)", colors: [PropertyColor.Pink, PropertyColor.Orange] },
      [CardType.DoubleRentWild]: { value: 3, name: "Double Rent (Wild)", colors: Object.values(PropertyColor) },
      [CardType.ForcedDebt]: { value: 2, name: "Forced Debt" },
      [CardType.GoAgain]: { value: 1, name: "Go Again" },
      [CardType.Heist]: { value: 4, name: "Heist" },
      [CardType.MarketCrash]: { value: 4, name: "Market Crash" },
      [CardType.PassGoGoGo]: { value: 1, name: "Pass Go, Go, Go!" },
      [CardType.Repossession]: { value: 5, name: "Repossession" },
      [CardType.Shack]: { value: 3, name: "Shack" },
      [CardType.SuperSlyDeal]: { value: 3, name: "Super Sly Deal" },
      [CardType.TaxCollector]: { value: 5, name: "Tax Collector" },
      [CardType.ToughLuck]: { value: 5, name: "Tough Luck" },
      [CardType.UnfairTrade]: { value: 4, name: "Unfair Trade" },
      [CardType.Yoink]: { value: 2, name: "Yoink!" },
    };

    const defaultCard = defaults[type];
    
    return {
      id: `dev-card-${this.cardIdCounter}`,
      type,
      value: options.value ?? defaultCard.value,
      name: options.name ?? defaultCard.name,
      colors: options.colors ?? defaultCard.colors,
    };
  }

  giveCompleteSet(state: GameState, playerId: string, color: PropertyColor): void {
    const player = this.getPlayer(state, playerId);
    
    const setSize: Record<PropertyColor, number> = {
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

    const needed = setSize[color];
    const cards: Card[] = [];
    
    for (let i = 0; i < needed; i++) {
      cards.push(this.createCard(CardType.Property, {
        name: `${color} Property ${i + 1}`,
        colors: [color],
        value: 2,
      }));
    }

    player.properties.push({
      color,
      cards,
      house: null,
      hotel: null,
    });

    console.log(`[DevTools] Gave ${player.name} a complete ${color} set (${needed} cards)`);
  }

  clearHand(state: GameState, playerId: string): void {
    const player = this.getPlayer(state, playerId);
    const count = player.hand.length;
    player.hand = [];
    console.log(`[DevTools] Cleared ${count} cards from ${player.name}'s hand`);
  }

  setMoney(state: GameState, playerId: string, amount: number): void {
    const player = this.getPlayer(state, playerId);
    player.bank = [];
    
    // Add money cards to reach the desired amount
    let remaining = amount;
    const denominations = [10, 5, 4, 3, 2, 1];
    
    for (const denom of denominations) {
      while (remaining >= denom) {
        player.bank.push(this.createCard(CardType.Money, {
          value: denom,
          name: `$${denom}M`,
        }));
        remaining -= denom;
      }
    }

    console.log(`[DevTools] Set ${player.name}'s bank to $${amount}M`);
  }

  private getPlayer(state: GameState, playerId: string): Player {
    const player = state.players.find(p => p.id === playerId);
    if (!player) throw new Error(`Player ${playerId} not found`);
    return player;
  }
}

// Export singleton instance
export const devTools = new DevToolsImpl();
