import {
  type Card,
  CardType,
  type CardCategory,
  type GameState,
  type GiveAwayPayload,
  type OpenResponse,
  type PendingAction,
  type PlayActionPayload,
  type Player,
  PropertyColor,
  SET_SIZE,
  isRainbowWildcard,
  isSetComplete,
} from "../models/types.ts";
import { type GameEngine, isPaymentAction, keepValue } from "./game-engine.ts";
import {
  colorCount,
  giveAwayPile,
  hasRealCard,
  isRentCard,
  payableCards,
  shackOn,
  showsColor,
} from "./no-mercy.ts";

/** One thing a bot could do now. The highest score wins. */
interface Option {
  score: number;
  run: () => void;
}

const WINS = 1000;
const sum = (cards: Card[]) => cards.reduce((n, c) => n + c.value, 0);
const tableOf = (p: Player) => p.properties.flatMap((s) => s.cards);
const maxBy = <T>(items: T[], score: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>(
    (best, item) =>
      best === undefined || score(item) > score(best) ? item : best,
    undefined,
  );

function completeColors(player: Player): Set<PropertyColor> {
  return new Set(player.properties.filter(isSetComplete).map((s) => s.color));
}

/** Whether `extra` more cards of a colour give this player one more set. */
function completes(player: Player, color: PropertyColor, extra = 1): boolean {
  return (
    color !== PropertyColor.Unassigned &&
    !completeColors(player).has(color) &&
    colorCount(player, color) + extra >= SET_SIZE[color]
  );
}

/**
 * How a bot plays No Mercy. It only ever looks at what a person in its seat
 * could see: its own hand, the tables, the banks and how many cards the others
 * hold.
 */
export class NoMercyBot {
  constructor(private readonly engine: GameEngine) {}

  private get rules() {
    return this.engine.noMercy;
  }

  // -- Its own turn --

  /** The next step of the bot's turn, or null when it is done. */
  nextStep(state: GameState, me: Player): (() => void) | null {
    const debts = this.rules.debtsDue(state);
    if (debts.length > 0) return () => this.repay(state, me);

    const recolor = this.usefulRecolor(state, me);
    if (recolor) return recolor;

    const options = me.hand.flatMap((card) => {
      const option =
        card.type === CardType.Property ||
        card.type === CardType.PropertyWildcard
          ? this.layDown(state, me, card)
          : this.bestPlay(state, me, card);
      const bank = this.bankOption(state, me, card);
      return [option, bank].filter((o) => o !== null);
    });
    return maxBy(options, (o) => o.score)?.run ?? null;
  }

  private repay(state: GameState, me: Player): void {
    const holders = this.rules
      .debtsDue(state)
      .map((d) => state.players.find((p) => p.id === d.holderId)!);
    const holder = maxBy(holders, (p) => -completeColors(p).size)!;
    const cost = (card: Card): number => {
      if (isRainbowWildcard(card)) return 14;
      if (card.colors && !isRentCard(card)) {
        const helps = card.colors.some((c) => completes(holder, c));
        if (helps && completeColors(holder).size >= 2) return 100;
        return 6 + card.value + (helps ? 6 : 0);
      }
      if (card.type === CardType.JustSayNo) return 9;
      if (card.type === CardType.Money) return card.value;
      return card.value + (this.rules.canPlay(state, holder, card) ? 5 : 0);
    };
    const card = maxBy(me.hand, (c) => -cost(c))!;
    this.rules.repayDebt(state, me.id, holder.id, card.id);
  }

  /** Turn a wild over when that finishes a set and breaks none. */
  private usefulRecolor(state: GameState, me: Player): (() => void) | null {
    for (const set of me.properties) {
      for (const card of set.cards) {
        if (card.type !== CardType.PropertyWildcard) continue;
        if (isSetComplete(set) && colorCount(me, set.color) === SET_SIZE[set.color]) {
          continue;
        }
        const alone = !me.properties
          .filter((s) => s.color === set.color)
          .flatMap((s) => s.cards)
          .some((c) => c !== card && !isRainbowWildcard(c));
        if (alone && shackOn(me, set.color)) continue;
        const color = card.colors!.find(
          (c) =>
            c !== set.color &&
            completes(me, c) &&
            (!isRainbowWildcard(card) || hasRealCard(me, c)),
        );
        if (color) {
          return () => {
            this.engine.rearrangeProperty(state, me.id, card.id, color);
          };
        }
      }
    }
    return null;
  }

  private layDown(state: GameState, me: Player, card: Card): Option | null {
    const color =
      card.type === CardType.Property
        ? card.colors![0]!
        : this.rules.colorsForWildcard(me, card)[0]!;
    const finishes = completes(me, color);
    const score =
      finishes && completeColors(me).size >= 2
        ? WINS
        : 50 +
          (finishes ? 25 : 0) +
          (10 * colorCount(me, color)) / SET_SIZE[color];
    return {
      score,
      run: () => this.engine.playCardToProperty(state, me.id, card.id, color),
    };
  }

  private bankOption(state: GameState, me: Player, card: Card): Option | null {
    if (card.colors && !isRentCard(card)) return null;
    const run = () => this.engine.playCardToBank(state, me.id, card.id);
    // Somebody with nothing to pay with goes into debt at the first rent.
    const need = sum(me.bank) < 8 ? 18 : 0;
    if (card.type === CardType.Money) {
      return { score: 14 + need + card.value, run };
    }
    // The rest is worth more played, unless the hand is overflowing.
    if (me.hand.length <= state.settings.maxHandSize) return null;
    return { score: card.type === CardType.JustSayNo ? 1 : 4, run };
  }

  // -- Choosing how to play a card --

  private bestPlay(state: GameState, me: Player, card: Card): Option | null {
    const best = this.howToPlay(state, me, card);
    return (
      best && {
        score: best.score + Math.random() * 4,
        run: () => this.engine.playActionCard(state, me.id, best.payload),
      }
    );
  }

  /** The best way to play this action card, and what that is worth. */
  private howToPlay(
    state: GameState,
    me: Player,
    card: Card,
  ): { score: number; payload: PlayActionPayload } | null {
    if (card.type === CardType.JustSayNo || card.type === CardType.Money) {
      return null;
    }
    if (!this.rules.canPlay(state, me, card)) return null;
    const cardId = card.id;
    const present = state.players.filter((p) => p !== me && p.connected);
    const targets = this.rules
      .targetsFor(state, me, card)
      .filter((p) => p.connected);
    const done = completeColors(me);

    if (isRentCard(card)) {
      const color = maxBy(this.rules.rentColors(me, card), (c) =>
        this.engine.calculateRent(me, c),
      )!;
      const twice =
        card.type === CardType.DoubleRentDual ||
        card.type === CardType.DoubleRentWild;
      const amount = this.engine.calculateRent(me, color) * (twice ? 2 : 1);
      const income = present.reduce(
        (n, p) => n + Math.min(amount, sum(payableCards(p)) || 2),
        0,
      );
      return {
        score: 16 + 3 * income,
        payload: { action: "rent", cardId, color },
      };
    }

    switch (card.type) {
      case CardType.PassGoGoGo: {
        const draws =
          state.settings.maxHandSize -
          me.hand.filter((c) => c !== card).length;
        return {
          score: draws >= 2 ? 24 + 8 * draws : 6,
          payload: { action: "passGoGoGo", cardId },
        };
      }

      case CardType.GoAgain:
        return {
          score: this.rules.playsLeft(state) === 1 ? 75 : 5,
          payload: { action: "goAgain", cardId },
        };

      case CardType.Shack: {
        const colors = me.properties
          .map((s) => s.color)
          .filter((c) => hasRealCard(me, c) && !shackOn(me, c));
        const chargeable = (c: PropertyColor) =>
          me.hand.some((h) => this.rules.rentColors(me, h).includes(c));
        const setColor = maxBy(
          colors,
          (c) => this.engine.calculateRent(me, c) + (chargeable(c) ? 20 : 0),
        )!;
        const soon =
          chargeable(setColor) && this.rules.playsLeft(state) >= 2;
        return {
          score: soon ? 62 : 28,
          payload: { action: "shack", cardId, setColor },
        };
      }

      case CardType.DealBreaker: {
        const options = targets.flatMap((p) =>
          p.properties
            .filter(isSetComplete)
            .map((set) => ({ p, set, fresh: !done.has(set.color) })),
        );
        const pick = maxBy(
          options,
          ({ p, set, fresh }) =>
            (fresh ? 20 : 0) +
            10 * completeColors(p).size +
            this.engine.calculateRent(p, set.color),
        );
        if (!pick) return null;
        return {
          score: pick.fresh && done.size >= 2 ? WINS : 85,
          payload: {
            action: "dealBreaker",
            cardId,
            targetPlayerId: pick.p.id,
            targetSetColor: pick.set.color,
          },
        };
      }

      case CardType.SuperSlyDeal: {
        const loot = (color: PropertyColor) =>
          present.flatMap((p) =>
            tableOf(p).filter((c) => showsColor(c, color)),
          );
        const worth = (color: PropertyColor) => {
          const count = loot(color).length;
          if (count === 0) return 0;
          const finishes = completes(me, color, count);
          if (finishes && done.size >= 2) return WINS;
          return 32 + 9 * count + (finishes ? 20 : 0);
        };
        const colors = Object.values(PropertyColor).filter(
          (c) => c !== PropertyColor.Unassigned && loot(c).length > 0,
        );
        const color = maxBy(colors, worth);
        if (!color) return null;
        return {
          score: worth(color),
          payload: { action: "superSlyDeal", cardId, color },
        };
      }

      case CardType.MarketCrash: {
        const useful = (p: Player, c: Card) => {
          const set = p.properties.find((s) => s.cards.includes(c))!;
          const colors = isRainbowWildcard(c) ? [] : c.colors!;
          return (
            keepValue(c) +
            (colors.some((color) => completes(me, color)) ? 30 : 0) +
            (colors.some((color) => hasRealCard(me, color)) ? 8 : 0) +
            (isSetComplete(set) ? 12 * completeColors(p).size : 0)
          );
        };
        const picks: Record<string, string> = {};
        let gain = 0;
        for (const p of targets) {
          const best = maxBy(tableOf(p), (c) => useful(p, c))!;
          picks[p.id] = best.id;
          gain += useful(p, best);
        }
        return {
          score: 30 + gain,
          payload: { action: "marketCrash", cardId, picks },
        };
      }

      case CardType.Heist: {
        const picks: Record<string, string> = {};
        let gain = 0;
        for (const p of targets) {
          const best = maxBy(p.bank, (c) => c.value)!;
          picks[p.id] = best.id;
          gain += best.value;
        }
        return {
          score: 18 + 3 * gain,
          payload: { action: "heist", cardId, picks },
        };
      }

      default: {
        const choice = this.againstOne(state, me, card, targets);
        return choice;
      }
    }
  }

  /** The cards aimed at a single player: pick who, and what it is worth. */
  private againstOne(
    state: GameState,
    me: Player,
    card: Card,
    targets: Player[],
  ): { score: number; payload: PlayActionPayload } | null {
    const cardId = card.id;
    const worth = (p: Player): number => {
      switch (card.type) {
        case CardType.Yoink:
          return 26 + 3 * Math.min(10, sum(payableCards(p)));
        case CardType.TaxCollector:
          return 18 + 3 * (sum(p.bank) - Math.max(...p.bank.map((c) => c.value)));
        case CardType.Repossession:
          return 20 + 6 * tableOf(p).length + 15 * completeColors(p).size;
        case CardType.UnfairTrade:
          return 4 * (sum(p.bank) - sum(me.bank));
        case CardType.ToughLuck:
          return 14 + 5 * p.hand.length;
        case CardType.ForcedDebt:
          return 26 + 4 * completeColors(p).size;
        default:
          return 0;
      }
    };
    const target = maxBy(targets, worth);
    if (!target) return null;
    const score = worth(target);
    if (score <= 12) return null;
    const targetPlayerId = target.id;

    switch (card.type) {
      case CardType.ToughLuck: {
        // Most of the deck is action cards; property is worth the most.
        const category: CardCategory =
          Math.random() < 0.55 ? "action" : "property";
        return {
          score,
          payload: { action: "toughLuck", cardId, targetPlayerId, category },
        };
      }
      case CardType.Yoink:
        return { score, payload: { action: "yoink", cardId, targetPlayerId } };
      case CardType.TaxCollector:
        return {
          score,
          payload: { action: "taxCollector", cardId, targetPlayerId },
        };
      case CardType.Repossession:
        return {
          score,
          payload: { action: "repossession", cardId, targetPlayerId },
        };
      case CardType.UnfairTrade:
        return {
          score,
          payload: { action: "unfairTrade", cardId, targetPlayerId },
        };
      case CardType.ForcedDebt:
        return {
          score,
          payload: { action: "forcedDebt", cardId, targetPlayerId },
        };
      default:
        return null;
    }
  }

  // -- Answers --

  /** A card repaid to the bot: play it if that is worth more than its value. */
  useReceivedCard(state: GameState, me: Player): void {
    const card = state.turn!.receivedCard!.card;
    const best = this.howToPlay(state, me, card);
    const play = best && best.score > 20 + card.value ? best.payload : undefined;
    this.rules.useReceivedCard(state, me.id, play);
  }

  respond(
    state: GameState,
    me: Player,
    action: PendingAction,
    open: OpenResponse,
  ): void {
    const canSayNo =
      me.hand.some((c) => c.type === CardType.JustSayNo) &&
      (state.turn!.playerId !== me.id || this.rules.playsLeft(state) > 0);
    if (canSayNo && Math.random() < this.wantsNo(state, me, action, open)) {
      this.engine.respondJustSayNo(state, me.id);
    } else if (
      !open.chain &&
      (action.type === "repossession" || action.type === "taxCollector")
    ) {
      this.rules.giveAway(
        state,
        me.id,
        this.giveAway(state, me, action, action.type),
      );
    } else {
      this.engine.settleFor(state, me.id);
    }
  }

  /** How much the bot would like to stop this, from 0 to 1. */
  private wantsNo(
    state: GameState,
    me: Player,
    action: PendingAction,
    open: OpenResponse,
  ): number {
    const target = state.players.find((p) => p.id === open.targetId)!;
    const source = state.players.find((p) => p.id === action.sourcePlayerId)!;
    const stake = this.stake(action, target, source);
    // Keeping up an exchange costs a second card.
    return open.chain ? stake * 0.75 : stake;
  }

  private stake(action: PendingAction, target: Player, source: Player): number {
    const chosen = action.selectedCards ?? {};
    const danger = completeColors(source).size >= 2;
    const losing = (cards: Card[]) => {
      const sets = target.properties.filter(isSetComplete);
      if (danger && cards.length > 0) return 1;
      if (sets.some((s) => s.cards.some((c) => cards.includes(c)))) return 0.9;
      return cards.length >= 3 ? 0.8 : cards.length === 2 ? 0.55 : 0.3;
    };
    if (isPaymentAction(action)) {
      const loss = Math.min(action.amount!, sum(payableCards(target)));
      if (loss === 0) return 0.1;
      return loss >= 8 ? 0.8 : loss >= 5 ? 0.55 : 0.15;
    }
    switch (action.type) {
      case "dealBreaker":
        return 1;
      case "superSlyDeal":
        return losing(
          tableOf(target).filter((c) => showsColor(c, chosen.color!)),
        );
      case "marketCrash":
        return losing(
          tableOf(target).filter((c) => c.id === chosen.picks?.[target.id]),
        );
      case "repossession":
        return tableOf(target).length >= 3 ? 0.95 : 0.4;
      case "taxCollector":
        return sum(target.bank) >= 8 ? 0.8 : 0.3;
      case "unfairTrade":
        return sum(target.bank) - sum(source.bank) >= 4 ? 0.8 : 0;
      case "heist": {
        const card = target.bank.find(
          (c) => c.id === chosen.picks?.[target.id],
        );
        return (card?.value ?? 0) >= 5 ? 0.45 : 0.05;
      }
      case "toughLuck":
        return target.hand.length >= 5 ? 0.45 : 0.2;
      default:
        return 0.2;
    }
  }

  /** Keep what is worth most; send the rest where it does the least harm. */
  private giveAway(
    state: GameState,
    me: Player,
    action: PendingAction,
    type: "repossession" | "taxCollector",
  ): GiveAwayPayload {
    const pile = giveAwayPile(me, type);
    const keep = maxBy(pile, keepValue)!;
    const receivers = this.rules.receivers(state, me);
    const handed = new Map(receivers.map((p) => [p, [] as Card[]]));
    const gifts: Record<string, string> = {};

    const harm = (p: Player, card: Card) => {
      const got = handed.get(p)!;
      const toSource = p.id === action.sourcePlayerId ? 1.5 : 0;
      if (type === "taxCollector") return (sum(p.bank) + sum(got)) / 5 + toSource;
      const sets = completeColors(p).size;
      const worst = Math.max(
        0,
        ...(isRainbowWildcard(card) ? [] : (card.colors ?? [])).map((color) => {
          const also = got.filter((c) => showsColor(c, color)).length;
          return completes(p, color, also + 1)
            ? 4 + 20 * Math.max(0, sets - 1)
            : (colorCount(p, color) + also) / SET_SIZE[color];
        }),
      );
      return worst + sets + toSource + got.length / 10;
    };
    for (const card of pile) {
      if (card === keep) continue;
      const to = maxBy(receivers, (p) => -harm(p, card))!;
      gifts[card.id] = to.id;
      handed.get(to)!.push(card);
    }
    return this.rules.withShacks(me, type, { keepCardId: keep.id, gifts });
  }
}
