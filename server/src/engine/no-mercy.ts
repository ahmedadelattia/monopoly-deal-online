import {
  type Card,
  CardType,
  type CardCategory,
  DEBT_CHIPS,
  type GameEvent,
  GamePhase,
  type GameState,
  type GiveAwayPayload,
  type PendingAction,
  type PlayActionPayload,
  type Player,
  PropertyColor,
  type PropertySet,
  SET_SIZE,
  TurnPhase,
  cardCategory,
  getOpenResponses,
  isNoMercy,
  isRainbowWildcard,
  isSetComplete,
} from "../models/types.ts";
import { type GameEngine, isPaymentAction, keepValue } from "./game-engine.ts";

/**
 * The No Mercy rules, as far as they differ from the house ones.
 *
 * How a repaid debt fits into a turn. The debtor gives a card away in their
 * own turn, and its new owner uses it on the spot. That use can be a whole
 * action of its own, rent for example, with several people paying and saying
 * no. Nothing has to be stacked for it: the repayment is finished the moment
 * the card changes hands, so the steps simply follow each other.
 *
 *   repayDebt -> turn.receivedCard (its new owner decides)
 *             -> turn.pendingAction (source: the new owner, not the debtor)
 *             -> pending wildcards
 *             -> resumeTurn: the debtor plays on, next debt first
 *
 * Whoever's turn it is stays turn.playerId throughout, which is also what
 * decides whose Just Say No costs a play.
 *
 * On the table a colour is one group per player, kept in shape by `tidy`:
 * full sets first, at most one Shack, and never only any-colour wilds. That
 * last point is what lets isSetComplete stay as simple as it is.
 */

const RENT_TYPES = [
  CardType.RentDual,
  CardType.RentWild,
  CardType.DoubleRentDual,
  CardType.DoubleRentWild,
];
const ANY_COLOR_RENTS = [CardType.RentWild, CardType.DoubleRentWild];
const DOUBLE_RENTS = [CardType.DoubleRentDual, CardType.DoubleRentWild];

export function isRentCard(card: Card): boolean {
  return RENT_TYPES.includes(card.type);
}

/** Handed over for a debt, these go to the bank without a choice. */
const BANK_ONLY = [
  CardType.Money,
  CardType.GoAgain,
  CardType.JustSayNo,
];

const CARD_FOR_ACTION: Record<string, CardType[]> = {
  rent: RENT_TYPES,
  dealBreaker: [CardType.DealBreaker],
  forcedDebt: [CardType.ForcedDebt],
  goAgain: [CardType.GoAgain],
  heist: [CardType.Heist],
  marketCrash: [CardType.MarketCrash],
  passGoGoGo: [CardType.PassGoGoGo],
  repossession: [CardType.Repossession],
  shack: [CardType.Shack],
  superSlyDeal: [CardType.SuperSlyDeal],
  taxCollector: [CardType.TaxCollector],
  toughLuck: [CardType.ToughLuck],
  unfairTrade: [CardType.UnfairTrade],
  yoink: [CardType.Yoink],
};

const YOINK_AMOUNT = 10;

export function newDebtChips(): null[] {
  return Array.from({ length: DEBT_CHIPS }, () => null);
}

export function chipsLeft(player: Player): number {
  return (player.debtChips ?? []).filter((holder) => holder === null).length;
}

function tableCards(player: Player): Card[] {
  return player.properties.flatMap((s) => s.cards);
}

function shacks(player: Player): Card[] {
  return player.properties.flatMap((s) => (s.shack ? [s.shack] : []));
}

export function colorCount(player: Player, color: PropertyColor): number {
  return player.properties
    .filter((s) => s.color === color)
    .reduce((n, s) => n + s.cards.length, 0);
}

export function hasRealCard(player: Player, color: PropertyColor): boolean {
  return player.properties.some(
    (s) => s.color === color && s.cards.some((c) => !isRainbowWildcard(c)),
  );
}

export function shackOn(player: Player, color: PropertyColor): Card | null {
  return (
    player.properties.find((s) => s.color === color && s.shack)?.shack ?? null
  );
}

/** An any-colour wild only ever joins a group that has something to join. */
export function takesRainbow(player: Player, color: PropertyColor): boolean {
  return (
    color !== PropertyColor.Unassigned &&
    hasRealCard(player, color) &&
    colorCount(player, color) % SET_SIZE[color] !== 0
  );
}

/** What a debt can be settled with: anything but the any-colour wilds. */
export function payableCards(player: Player): Card[] {
  return [
    ...player.bank,
    ...shacks(player),
    ...tableCards(player).filter((c) => !isRainbowWildcard(c)),
  ];
}

const sum = (cards: Card[]) => cards.reduce((n, c) => n + c.value, 0);

/** The cheapest loss that covers the amount, or everything if nothing does. */
export function chooseNoMercyPayment(player: Player, owed: number): string[] {
  const buildings = shacks(player);
  const inFullSet = new Set(
    player.properties.filter(isSetComplete).flatMap((s) => s.cards),
  );
  const loss = (card: Card) =>
    player.bank.includes(card)
      ? 0
      : buildings.includes(card)
        ? 1
        : inFullSet.has(card)
          ? 3
          : 2;
  const options = payableCards(player).sort(
    (a, b) => loss(a) - loss(b) || a.value - b.value,
  );

  let chosen: Card[] = [];
  for (const card of options) {
    if (sum(chosen) >= owed) break;
    chosen.push(card);
  }
  // The last card added may have made earlier ones unnecessary.
  for (const card of [...chosen].reverse()) {
    if (sum(chosen) - card.value >= owed) {
      chosen = chosen.filter((c) => c !== card);
    }
  }
  return chosen.map((c) => c.id);
}

/** What a Repossession or a Tax Collector is about: all but one of these. */
export function giveAwayPile(
  player: Player,
  type: "repossession" | "taxCollector",
): Card[] {
  return type === "taxCollector" ? player.bank : tableCards(player);
}

/**
 * The Shacks that have to go when only `keepCardId` stays, and the given
 * properties each of them can go with. A Shack on a single property that is
 * kept stays where it is: its group is not broken up.
 */
export function departingShacks(
  player: Player,
  keepCardId: string,
): { shack: Card; color: PropertyColor; companions: Card[] }[] {
  return player.properties.flatMap(({ shack, color }) => {
    if (!shack) return [];
    const companions = player.properties
      .filter((s) => s.color === color)
      .flatMap((s) => s.cards)
      .filter((c) => c.id !== keepCardId);
    return companions.length > 0 ? [{ shack, color, companions }] : [];
  });
}

/** Whether Super Sly Deal takes this card when `color` is called. */
export function showsColor(card: Card, color: PropertyColor): boolean {
  return card.colors?.includes(color) ?? false;
}

function isGiveAway(
  action: PendingAction,
): action is PendingAction & { type: "repossession" | "taxCollector" } {
  return action.type === "repossession" || action.type === "taxCollector";
}

/** A property on its way from one table to another. */
interface Taken {
  card: Card;
  /** The colour it was used as. */
  color: PropertyColor;
  /** It was the last property of its group, so the Shack came along. */
  shack: Card | null;
}

export class NoMercyRules {
  constructor(private readonly engine: GameEngine) {}

  // -- Groups --

  /** Put a player's groups back in shape after any change to them. */
  tidy(player: Player): void {
    const colors = new Set(player.properties.map((s) => s.color));
    colors.delete(PropertyColor.Unassigned);

    for (const color of colors) {
      const sets = player.properties.filter((s) => s.color === color);
      const cards = sets.flatMap((s) => s.cards);
      const buildings = sets.flatMap((s) => (s.shack ? [s.shack] : []));
      const rank = (c: Card) =>
        isRainbowWildcard(c) ? 2 : c.type === CardType.PropertyWildcard ? 1 : 0;
      const sorted = [...cards].sort((a, b) => rank(a) - rank(b));

      const groups: PropertySet[] = [];
      for (let i = 0; i < sorted.length; i += SET_SIZE[color]) {
        const part = sorted.slice(i, i + SET_SIZE[color]);
        if (part.every(isRainbowWildcard)) {
          for (const card of part) this.addUnassigned(player, card);
        } else {
          groups.push({ color, cards: part, house: null, hotel: null });
        }
      }

      const [first, ...extra] = buildings;
      if (groups[0]) groups[0].shack = first ?? null;
      else if (first) extra.push(first);
      player.bank.push(...extra);

      const at = player.properties.indexOf(sets[0]!);
      player.properties.splice(at, 1, ...groups);
      player.properties = player.properties.filter((s) => !sets.includes(s));
    }
    player.properties = player.properties.filter((s) => s.cards.length > 0);
  }

  private addUnassigned(player: Player, card: Card): void {
    this.engine.addPropertyToPlayer(player, card, PropertyColor.Unassigned);
  }

  private take(player: Player, cardId: string): Taken {
    const set = player.properties.find((s) =>
      s.cards.some((c) => c.id === cardId),
    );
    if (!set) throw new Error("Card not found in properties");
    const { color } = set;
    const card = set.cards.find((c) => c.id === cardId)!;
    set.cards = set.cards.filter((c) => c !== card);

    let shack: Card | null = null;
    if (!hasRealCard(player, color)) {
      for (const s of player.properties) {
        if (s.color !== color || !s.shack) continue;
        shack = s.shack;
        s.shack = null;
      }
    }
    this.tidy(player);
    return { card, color, shack };
  }

  /**
   * Lay a property on a table. Its new owner picks the colour of a wild,
   * unless `asColor` settles it. A wild that brings a Shack along keeps the
   * colour that Shack was built on.
   */
  private place(
    state: GameState,
    player: Player,
    { card, color, shack }: Taken,
    asColor?: PropertyColor,
  ): void {
    const target =
      asColor ?? (shack && !isRainbowWildcard(card) ? color : undefined);
    if (card.type === CardType.PropertyWildcard) {
      const options = target
        ? [target]
        : this.colorsForWildcard(player, card);
      const choice = options[0]!;
      if (options.length > 1 && player.connected) {
        this.engine.queueWildcardAssignment(state, player.id, card);
      } else if (
        isRainbowWildcard(card) &&
        choice !== PropertyColor.Unassigned &&
        !takesRainbow(player, choice)
      ) {
        this.addUnassigned(player, card);
      } else {
        this.engine.addPropertyToPlayer(player, card, choice);
      }
    } else {
      this.engine.addPropertyToPlayer(player, card, card.colors![0]!);
    }
    if (shack) this.placeShack(player, shack, target ?? color);
    this.tidy(player);
  }

  private placeShack(player: Player, shack: Card, color: PropertyColor): void {
    const set = player.properties.find(
      (s) => s.color === color && s.cards.some((c) => !isRainbowWildcard(c)),
    );
    if (set && !shackOn(player, color)) set.shack = shack;
    else player.bank.push(shack);
  }

  /** Where a wild may go, the most useful colour first. */
  colorsForWildcard(player: Player, card: Card): PropertyColor[] {
    const rainbow = isRainbowWildcard(card);
    const worth = (color: PropertyColor) => {
      const have = colorCount(player, color);
      if (have >= SET_SIZE[color]) return -1;
      return (have + 1) / SET_SIZE[color] + (hasRealCard(player, color) ? 1 : 0);
    };
    const colors = (card.colors ?? [])
      .filter((c) => c !== PropertyColor.Unassigned)
      .filter((c) => !rainbow || takesRainbow(player, c))
      .sort((a, b) => worth(b) - worth(a));
    return rainbow ? [...colors, PropertyColor.Unassigned] : colors;
  }

  playProperty(
    player: Player,
    card: Card,
    asColor: PropertyColor | null,
  ): PropertyColor {
    const color = asColor ?? PropertyColor.Unassigned;
    this.checkColor(player, card, color);
    this.engine.removeFromHand(player, card.id);
    this.engine.addPropertyToPlayer(player, card, color);
    this.tidy(player);
    return color;
  }

  private checkColor(player: Player, card: Card, color: PropertyColor): void {
    if (!showsColor(card, color)) {
      throw new Error("Card cannot be used for that color");
    }
    if (
      isRainbowWildcard(card) &&
      color !== PropertyColor.Unassigned &&
      !takesRainbow(player, color)
    ) {
      throw new Error("There is no unfinished set of that color to join");
    }
  }

  /** Recolouring a wild: free, but only in one's own turn between plays. */
  recolor(
    state: GameState,
    player: Player,
    cardId: string,
    toColor: PropertyColor,
  ): void {
    if (this.engine.getTurn(state).phase !== TurnPhase.Play) {
      throw new Error("Must resolve pending action first");
    }
    const set = player.properties.find((s) =>
      s.cards.some((c) => c.id === cardId),
    );
    const card = set?.cards.find((c) => c.id === cardId);
    if (!set || !card) throw new Error("Card not found on table");
    if (card.type !== CardType.PropertyWildcard) {
      throw new Error("Only wildcards can be rearranged");
    }
    if (set.color === toColor) return;
    this.checkColor(player, card, toColor);
    const others = player.properties
      .filter((s) => s.color === set.color)
      .flatMap((s) => s.cards)
      .filter((c) => c !== card);
    if (shackOn(player, set.color) && others.every(isRainbowWildcard)) {
      throw new Error("The Shack needs this property");
    }

    set.cards = set.cards.filter((c) => c !== card);
    this.engine.addPropertyToPlayer(player, card, toColor);
    this.tidy(player);
  }

  // -- Debts --

  playsLeft(state: GameState): number {
    const turn = state.turn;
    return turn
      ? Math.max(0, state.settings.movesPerTurn - turn.cardsPlayed)
      : 0;
  }

  startTurn(state: GameState): void {
    const turn = this.engine.getTurn(state);
    const chips = this.engine.getPlayer(state, turn.playerId).debtChips ?? [];
    turn.debtsDue = chips.flatMap((holder, i) => (holder ? [i] : []));
  }

  /** The chips that still have to be bought back before anything else. */
  debtsDue(state: GameState): { chip: number; holderId: string }[] {
    const turn = state.turn;
    if (!isNoMercy(state.settings) || !turn || !turn.debtsDue) return [];
    const player = state.players.find((p) => p.id === turn.playerId);
    if (!player || player.hand.length === 0 || this.playsLeft(state) === 0) {
      return [];
    }
    return turn.debtsDue.flatMap((chip) => {
      const holderId = player.debtChips?.[chip];
      return holderId ? [{ chip, holderId }] : [];
    });
  }

  assertDebtsPaid(state: GameState): void {
    if (this.debtsDue(state).length > 0) {
      throw new Error("Repay your debts first");
    }
  }

  repayDebt(
    state: GameState,
    playerId: string,
    holderId: string,
    cardId: string,
  ): void {
    this.engine.assertCurrentPlayer(state, playerId);
    const turn = this.engine.getTurn(state);
    if (turn.phase !== TurnPhase.Play) {
      throw new Error("Must resolve pending action first");
    }
    const debt = this.debtsDue(state).find((d) => d.holderId === holderId);
    if (!debt) throw new Error("You owe that player nothing right now");
    const player = this.engine.getPlayer(state, playerId);
    const holder = this.engine.getPlayer(state, holderId);

    const card = this.engine.removeFromHand(player, cardId);
    player.debtChips![debt.chip] = null;
    turn.debtsDue = turn.debtsDue!.filter((chip) => chip !== debt.chip);
    this.engine.incrementPlays(state);
    this.engine.record(state, {
      kind: "debtRepaid",
      actorId: playerId,
      targetId: holderId,
      cards: [card],
    });
    this.receive(state, holder, playerId, card);
    state.lastActivityAt = Date.now();
  }

  /** Give up the least valuable card for the first debt that is due. */
  repayForThem(state: GameState): boolean {
    const debt = this.debtsDue(state)[0];
    if (!debt) return false;
    const playerId = state.turn!.playerId;
    const card = [...this.engine.getPlayer(state, playerId).hand].sort(
      (a, b) => keepValue(a) - keepValue(b),
    )[0]!;
    this.repayDebt(state, playerId, debt.holderId, card.id);
    return true;
  }

  /** The holder of a repaid chip got a card and has to use it now. */
  private receive(
    state: GameState,
    holder: Player,
    fromPlayerId: string,
    card: Card,
  ): void {
    if (cardCategory(card) === "property") {
      this.place(state, holder, { card, color: card.colors![0]!, shack: null });
      this.checkWins(state, holder.id);
      return;
    }
    if (
      BANK_ONLY.includes(card.type) ||
      !holder.connected ||
      !this.canPlay(state, holder, card)
    ) {
      this.bankReceived(state, holder, card);
      return;
    }
    const turn = this.engine.getTurn(state);
    turn.receivedCard = {
      playerId: holder.id,
      fromPlayerId,
      card,
      expiresAt:
        state.settings.turnTimer > 0
          ? Date.now() + state.settings.turnTimer * 1000
          : null,
    };
    this.engine.pauseTurn(state);
  }

  private bankReceived(state: GameState, holder: Player, card: Card): void {
    holder.bank.push(card);
    this.engine.record(state, {
      kind: "banked",
      actorId: holder.id,
      cards: [card],
      received: true,
    });
  }

  /** Bank the card just received, or play it straight away. */
  useReceivedCard(
    state: GameState,
    playerId: string,
    play?: PlayActionPayload,
  ): void {
    this.engine.assertNotOver(state);
    const turn = this.engine.getTurn(state);
    const received = turn.receivedCard;
    if (!received || received.playerId !== playerId) {
      throw new Error("There is no repaid card for you to use");
    }
    const player = this.engine.getPlayer(state, playerId);
    if (play) {
      if (play.cardId !== received.card.id) {
        throw new Error("That is not the card you were given");
      }
      this.play(state, player, received.card, play, true);
    } else {
      turn.receivedCard = null;
      this.bankReceived(state, player, received.card);
    }
    this.engine.resumeTurn(state);
    state.lastActivityAt = Date.now();
  }

  private takeChip(
    state: GameState,
    holderId: string,
    debtor: Player,
    reason: GameEvent["reason"],
  ): boolean {
    const chip = debtor.debtChips?.indexOf(null) ?? -1;
    if (chip === -1) return false;
    debtor.debtChips![chip] = holderId;
    this.engine.record(state, {
      kind: "debtTaken",
      actorId: holderId,
      targetId: debtor.id,
      reason,
    });
    return true;
  }

  /** The table loses a player for good. */
  playerLeft(state: GameState, player: Player): void {
    const turn = state.turn;
    for (const other of state.players) {
      other.debtChips = other.debtChips?.map((holder, i) => {
        if (holder !== player.id) return holder;
        if (turn?.playerId === other.id) {
          turn.debtsDue = turn.debtsDue?.filter((chip) => chip !== i);
        }
        return null;
      });
    }
    player.debtChips = newDebtChips();
    if (!turn) return;

    const received = turn.receivedCard;
    if (received?.playerId === player.id) {
      turn.receivedCard = null;
      state.discardPile.push(received.card);
      this.engine.resumeTurn(state);
    } else if (received && turn.playerId === player.id) {
      this.settleReceived(state);
    }
    // The action they were playing with a repaid card goes with them.
    if (
      turn.pendingAction?.sourcePlayerId === player.id &&
      turn.playerId !== player.id
    ) {
      turn.pendingAction = null;
      this.engine.resumeTurn(state);
    }
  }

  settleReceived(state: GameState): void {
    const received = state.turn?.receivedCard;
    if (received) this.useReceivedCard(state, received.playerId);
  }

  // -- Playing cards --

  private others(state: GameState, player: Player): Player[] {
    const at = state.players.indexOf(player);
    return [
      ...state.players.slice(at + 1),
      ...state.players.slice(0, at),
    ];
  }

  private present(state: GameState, player: Player): Player[] {
    return this.others(state, player).filter((p) => p.connected);
  }

  /** The colours a rent card could collect something for. */
  rentColors(player: Player, card: Card): PropertyColor[] {
    const colors = new Set(player.properties.map((s) => s.color));
    return [...colors].filter(
      (c) =>
        (ANY_COLOR_RENTS.includes(card.type) || showsColor(card, c)) &&
        this.engine.calculateRent(player, c) > 0,
    );
  }

  /** Who a card can be played against. */
  targetsFor(state: GameState, player: Player, card: Card): Player[] {
    const others = this.others(state, player);
    switch (card.type) {
      case CardType.DealBreaker:
        return others.filter((p) => p.properties.some(isSetComplete));
      case CardType.ForcedDebt:
        return others.filter((p) => chipsLeft(p) > 0);
      case CardType.Repossession:
      case CardType.TaxCollector: {
        const type =
          card.type === CardType.Repossession ? "repossession" : "taxCollector";
        return others.filter((p) => giveAwayPile(p, type).length > 1);
      }
      case CardType.ToughLuck:
        return others.filter((p) => p.hand.length > 0);
      case CardType.UnfairTrade:
        return player.bank.length > 0 ? others : [];
      case CardType.Yoink:
        return others;
      case CardType.Heist:
        return this.present(state, player).filter((p) => p.bank.length > 0);
      case CardType.MarketCrash:
      case CardType.SuperSlyDeal:
        return this.present(state, player).filter(
          (p) => tableCards(p).length > 0,
        );
      default:
        return [];
    }
  }

  /** Whether playing this card, rather than banking it, would do anything. */
  canPlay(state: GameState, player: Player, card: Card): boolean {
    if (isRentCard(card)) return this.rentColors(player, card).length > 0;
    switch (card.type) {
      case CardType.PassGoGoGo:
        return (
          player.hand.filter((c) => c !== card).length <
          state.settings.maxHandSize
        );
      case CardType.GoAgain:
        return true;
      case CardType.Shack:
        return player.properties.some(
          (s) => hasRealCard(player, s.color) && !shackOn(player, s.color),
        );
      default:
        return this.targetsFor(state, player, card).length > 0;
    }
  }

  /**
   * Play a card for its effect, from the hand or, with `received`, one just
   * repaid. Everything is checked before the card goes anywhere.
   */
  play(
    state: GameState,
    player: Player,
    card: Card,
    payload: PlayActionPayload,
    received = false,
  ): void {
    if (!CARD_FOR_ACTION[payload.action]?.includes(card.type)) {
      throw new Error(`A ${card.type} card cannot be played as ${payload.action}`);
    }
    if (received && BANK_ONLY.includes(card.type)) {
      throw new Error("This card can only be banked");
    }
    let target: Player | undefined;
    if ("targetPlayerId" in payload) {
      const { targetPlayerId } = payload;
      if (targetPlayerId === player.id) {
        throw new Error("You cannot target yourself");
      }
      target = this.engine.getPlayer(state, targetPlayerId!);
    }
    const effect = this.prepare(state, player, card, payload, target);

    if (received) {
      state.turn!.receivedCard = null;
    } else {
      this.engine.removeFromHand(player, card.id);
      this.engine.incrementPlays(state);
    }
    this.engine.record(state, {
      kind: "played",
      actorId: player.id,
      cards: [card],
      targetId: target?.id,
      color:
        "color" in payload
          ? payload.color
          : "setColor" in payload
            ? payload.setColor
            : undefined,
      ...(received ? { received } : {}),
    });
    effect();
    state.lastActivityAt = Date.now();
  }

  /** Check a play and return what it does. Changes nothing itself. */
  private prepare(
    state: GameState,
    player: Player,
    card: Card,
    payload: PlayActionPayload,
    target: Player | undefined,
  ): () => void {
    const start = (
      type: PendingAction["type"],
      targets: Player[],
      extra: Partial<PendingAction> = {},
    ) =>
      this.engine.setPendingAction(
        state,
        card,
        {
          type,
          sourcePlayerId: player.id,
          targetPlayerIds: targets.map((p) => p.id),
          respondedPlayerIds: [],
          ...extra,
        },
        true,
      );
    const possible = () => this.targetsFor(state, player, card);

    switch (payload.action) {
      case "rent": {
        const { color } = payload;
        if (!this.rentColors(player, card).includes(color)) {
          throw new Error("You cannot charge rent for that color");
        }
        const doubled = DOUBLE_RENTS.includes(card.type);
        return () => {
          const parts = this.engine.rentParts(player, color, doubled ? 2 : 1);
          const amount =
            this.engine.calculateRent(player, color) * (doubled ? 2 : 1);
          this.engine.record(state, {
            kind: "rentCharged",
            actorId: player.id,
            color,
            amount,
            parts,
            ...(doubled ? { doubled } : {}),
          });
          start("rent", this.present(state, player), {
            amount,
            color,
            parts,
            ...(doubled ? { doubled } : {}),
          });
        };
      }

      case "passGoGoGo": {
        if (!this.canPlay(state, player, card)) {
          throw new Error("Your hand is full already");
        }
        return () => {
          state.discardPile.push(card);
          this.engine.drawCards(
            state,
            player,
            state.settings.maxHandSize - player.hand.length,
          );
        };
      }

      case "goAgain":
        return () => {
          state.discardPile.push(card);
          const turn = this.engine.getTurn(state);
          turn.cardsPlayed = state.settings.movesPerTurn;
          turn.goAgain = true;
          this.goAgainIfReady(state);
        };

      case "shack": {
        const { setColor } = payload;
        if (!hasRealCard(player, setColor)) {
          throw new Error("You have no properties of that color");
        }
        if (shackOn(player, setColor)) {
          throw new Error("There is a Shack there already");
        }
        return () => this.placeShack(player, card, setColor);
      }

      case "dealBreaker": {
        const { targetSetColor } = payload;
        if (
          !target!.properties.some(
            (s) => s.color === targetSetColor && isSetComplete(s),
          )
        ) {
          throw new Error("Target does not have a complete set of that color");
        }
        return () =>
          start("dealBreaker", [target!], { selectedCards: { targetSetColor } });
      }

      case "yoink":
        return () => start("yoink", [target!], { amount: YOINK_AMOUNT });

      case "forcedDebt":
        if (!possible().includes(target!)) {
          throw new Error("That player has no debt chip left");
        }
        return () => start("forcedDebt", [target!]);

      case "repossession":
      case "taxCollector": {
        const { action } = payload;
        if (!possible().includes(target!)) {
          throw new Error("That player has nothing to give away");
        }
        return () => start(action, [target!]);
      }

      case "toughLuck": {
        const { category } = payload;
        if (!["property", "money", "action"].includes(category)) {
          throw new Error("Choose property, money or action");
        }
        if (!possible().includes(target!)) {
          throw new Error("That player has no cards in hand");
        }
        return () => start("toughLuck", [target!], { selectedCards: { category } });
      }

      case "unfairTrade":
        if (player.bank.length === 0) {
          throw new Error("You need money in your bank to trade");
        }
        return () => start("unfairTrade", [target!]);

      case "heist":
      case "marketCrash": {
        const { action } = payload;
        const targets = possible();
        if (targets.length === 0) throw new Error("There is nothing to take");
        const picks: Record<string, string> = {};
        for (const p of targets) {
          const id = payload.picks?.[p.id];
          const from = action === "heist" ? p.bank : tableCards(p);
          if (!id || !from.some((c) => c.id === id)) {
            throw new Error("Choose one card from each player");
          }
          picks[p.id] = id;
        }
        return () => start(action, targets, { selectedCards: { picks } });
      }

      case "superSlyDeal": {
        const { color } = payload;
        if (!(color in SET_SIZE) || color === PropertyColor.Unassigned) {
          throw new Error("Choose a color");
        }
        const targets = possible().filter((p) =>
          tableCards(p).some((c) => showsColor(c, color)),
        );
        if (targets.length === 0) {
          throw new Error("Nobody has a property of that color");
        }
        return () => start("superSlyDeal", targets, { selectedCards: { color } });
      }

      default:
        throw new Error("Unknown action");
    }
  }

  /** After Go Again the turn is over as soon as the hand is down to seven. */
  goAgainIfReady(state: GameState): void {
    const turn = state.turn;
    if (!turn?.goAgain || turn.phase !== TurnPhase.Play) return;
    const player = this.engine.getPlayer(state, turn.playerId);
    if (this.engine.handExcess(state, player) === 0) {
      this.engine.advanceTurn(state);
    }
  }

  // -- Responses --

  /** In one's own turn a Just Say No is a play like any other. */
  assertCanSayNo(state: GameState, playerId: string): void {
    if (state.turn?.playerId === playerId && this.playsLeft(state) === 0) {
      throw new Error("You have no plays left for a Just Say No");
    }
  }

  saidNo(state: GameState, playerId: string): void {
    if (state.turn?.playerId === playerId) this.engine.incrementPlays(state);
  }

  /**
   * Whoever's turn it is cannot answer a no without a play left, so there is
   * nothing to ask them.
   */
  concedeHopeless(state: GameState, action: PendingAction): void {
    for (;;) {
      const turn = state.turn;
      if (turn?.pendingAction !== action || this.playsLeft(state) > 0) return;
      const open = getOpenResponses(action).find(
        (o) => o.chain && o.responderId === turn.playerId,
      );
      if (!open) return;
      this.engine.concedeChain(state, action, open.chain!);
    }
  }

  /** The answer for somebody who does not give one. */
  settle(state: GameState, action: PendingAction, target: Player): void {
    if (isPaymentAction(action)) {
      this.pay(
        state,
        action,
        target,
        chooseNoMercyPayment(target, action.amount!),
      );
    } else if (isGiveAway(action)) {
      this.giveAway(state, target.id, this.dealOut(state, action, target));
    } else {
      this.engine.respondAcceptAction(state, target.id);
    }
  }

  accept(state: GameState, action: PendingAction, target: Player): void {
    if (isGiveAway(action)) {
      throw new Error("Choose what to keep and who gets the rest");
    }
    if (isPaymentAction(action)) {
      if (payableCards(target).length > 0) {
        throw new Error("You must pay with the cards you have on the table");
      }
      this.pay(state, action, target, []);
      return;
    }
    this.engine.resolveActionForPlayer(state, target.id);
  }

  pay(
    state: GameState,
    action: PendingAction,
    payer: Player,
    cardIds: string[],
  ): void {
    const payable = payableCards(payer);
    const cards = cardIds.map((id) => {
      const card = payable.find((c) => c.id === id);
      if (!card) throw new Error(`Card ${id} cannot be used to pay`);
      return card;
    });
    const short = sum(cards) < action.amount!;
    if (short && cards.length < payable.length) {
      throw new Error("You must pay more — you still have assets on the table");
    }

    const source = this.engine.getPlayer(state, action.sourcePlayerId);
    const debt = short && chipsLeft(payer) > 0;

    // Shacks first: one that is paid with goes to the bank as money, one that
    // merely stood on a paid property goes along and stays on it.
    payer.bank = payer.bank.filter((c) => !cards.includes(c));
    for (const set of payer.properties) {
      if (set.shack && cards.includes(set.shack)) set.shack = null;
    }
    const properties = cards.filter((c) => cardCategory(c) === "property");
    const taken = properties.map((c) => this.take(payer, c.id));
    this.engine.recordPayment(state, action, payer.id, cards, {
      debt,
      along: taken.flatMap((t) => (t.shack ? [t.shack] : [])),
    });
    if (debt) this.takeChip(state, source.id, payer, action.type as "rent");
    source.bank.push(...cards.filter((c) => !properties.includes(c)));
    for (const item of taken) this.place(state, source, item);
    this.answered(state, action, payer.id);
  }

  giveAway(
    state: GameState,
    playerId: string,
    { keepCardId, gifts }: GiveAwayPayload,
  ): void {
    this.engine.assertNotOver(state);
    const action = this.engine.getTurn(state).pendingAction;
    if (!action || !isGiveAway(action)) {
      throw new Error("There is nothing to give away");
    }
    const open = this.engine.assertAwaited(action, playerId);
    if (open.chain || open.targetId !== playerId) {
      throw new Error("Finish the Just Say No exchange first");
    }
    const player = this.engine.getPlayer(state, playerId);
    const pile = giveAwayPile(player, action.type);
    if (!pile.some((c) => c.id === keepCardId)) {
      throw new Error("Choose one card to keep");
    }
    const receivers = this.receivers(state, player);
    const cards = pile.filter((c) => c.id !== keepCardId);
    const to: Record<string, string> = {};
    for (const card of cards) {
      const id = gifts?.[card.id];
      if (!id || !receivers.some((p) => p.id === id)) {
        throw new Error("Choose who gets each card");
      }
      to[card.id] = id;
    }

    const buildings =
      action.type === "repossession" ? departingShacks(player, keepCardId) : [];
    for (const { shack, companions } of buildings) {
      const options = new Set(companions.map((c) => to[c.id]!));
      const id =
        gifts[shack.id] ?? (options.size === 1 ? [...options][0] : undefined);
      if (!id || !options.has(id)) {
        throw new Error("A Shack goes with a property from its own group");
      }
      to[shack.id] = id;
    }
    const given = [...cards, ...buildings.map((b) => b.shack)];
    if (Object.keys(gifts).some((id) => !(id in to))) {
      throw new Error("Give away exactly the cards you do not keep");
    }

    for (const receiver of receivers) {
      const theirs = given.filter((c) => to[c.id] === receiver.id);
      if (theirs.length === 0) continue;
      this.engine.record(state, {
        kind: "gaveAway",
        actorId: playerId,
        targetId: receiver.id,
        cards: theirs,
        reason: action.type,
      });
    }

    if (action.type === "taxCollector") {
      player.bank = player.bank.filter((c) => c.id === keepCardId);
      for (const card of cards) {
        this.engine.getPlayer(state, to[card.id]!).bank.push(card);
      }
    } else {
      this.giveProperties(state, player, cards, buildings, to);
    }
    this.answered(state, action, playerId);
  }

  private giveProperties(
    state: GameState,
    player: Player,
    cards: Card[],
    buildings: ReturnType<typeof departingShacks>,
    to: Record<string, string>,
  ): void {
    for (const set of player.properties) {
      if (buildings.some((b) => b.shack === set.shack)) set.shack = null;
    }
    const items = cards.map((c) => this.take(player, c.id));
    for (const { shack, companions } of buildings) {
      // It travels on a property of its group, best one that has no other
      // colour to turn to.
      const carrier = items
        .filter(
          (i) =>
            companions.includes(i.card) && to[i.card.id] === to[shack.id],
        )
        .sort(
          (a, b) => (a.card.colors?.length ?? 0) - (b.card.colors?.length ?? 0),
        )[0]!;
      carrier.shack = shack;
    }
    for (const item of items) {
      this.place(state, this.engine.getPlayer(state, to[item.card.id]!), item);
    }
  }

  /** Who a Repossession or Tax Collector can hand cards to. */
  receivers(state: GameState, player: Player): Player[] {
    const present = this.present(state, player);
    return present.length > 0 ? present : this.others(state, player);
  }

  /** Keep the best card and deal the rest round the table. */
  dealOut(
    state: GameState,
    action: PendingAction & { type: "repossession" | "taxCollector" },
    player: Player,
  ): GiveAwayPayload {
    const pile = giveAwayPile(player, action.type);
    const keep = [...pile].sort((a, b) => keepValue(b) - keepValue(a))[0]!;
    const receivers = this.receivers(state, player);
    const gifts: Record<string, string> = {};
    pile
      .filter((c) => c !== keep)
      .forEach((c, i) => {
        gifts[c.id] = receivers[i % receivers.length]!.id;
      });
    return this.withShacks(player, action.type, { keepCardId: keep.id, gifts });
  }

  /** Send each Shack along with the first property that leaves its group. */
  withShacks(
    player: Player,
    type: "repossession" | "taxCollector",
    { keepCardId, gifts }: GiveAwayPayload,
  ): GiveAwayPayload {
    if (type === "taxCollector") return { keepCardId, gifts };
    const shackGifts = departingShacks(player, keepCardId).map(
      ({ shack, companions }) => [shack.id, gifts[companions[0]!.id]!],
    );
    return { keepCardId, gifts: { ...gifts, ...Object.fromEntries(shackGifts) } };
  }

  /** One target of an action has been dealt with. */
  private answered(
    state: GameState,
    action: PendingAction,
    playerId: string,
  ): void {
    action.respondedPlayerIds.push(playerId);
    this.checkWins(state, action.sourcePlayerId);
    this.engine.tryResolveAction(state);
    state.lastActivityAt = Date.now();
  }

  /** Several players may gain at once: whoever caused it is looked at first. */
  private checkWins(state: GameState, firstId: string): void {
    const first = this.engine.getPlayer(state, firstId);
    for (const player of [first, ...this.others(state, first)]) {
      this.engine.checkWin(state, player);
    }
  }

  /** Carry out an action nobody stopped. Payments and gifts go elsewhere. */
  resolve(state: GameState, action: PendingAction, target: Player): void {
    const source = this.engine.getPlayer(state, action.sourcePlayerId);
    const chosen = action.selectedCards ?? {};
    const note = (event: Partial<GameEvent> & Pick<GameEvent, "kind">) =>
      this.engine.record(state, {
        actorId: source.id,
        targetId: target.id,
        ...event,
      });

    switch (action.type) {
      case "forcedDebt":
        this.takeChip(state, source.id, target, "forcedDebt");
        break;

      case "heist": {
        const card = target.bank.find(
          (c) => c.id === chosen.picks?.[target.id],
        )!;
        target.bank = target.bank.filter((c) => c !== card);
        source.bank.push(card);
        note({ kind: "heist", cards: [card] });
        break;
      }

      case "marketCrash": {
        const taken = this.take(target, chosen.picks![target.id]!);
        note({
          kind: "marketCrash",
          cards: taken.shack ? [taken.card, taken.shack] : [taken.card],
        });
        this.place(state, source, taken);
        break;
      }

      case "superSlyDeal": {
        const color = chosen.color!;
        const taken = tableCards(target)
          .filter((c) => showsColor(c, color))
          .map((c) => this.take(target, c.id));
        note({
          kind: "superSlyDeal",
          color,
          cards: taken.flatMap((t) => (t.shack ? [t.card, t.shack] : [t.card])),
        });
        // Any-colour wilds last, so that they find a group to join.
        taken.sort(
          (a, b) =>
            Number(isRainbowWildcard(a.card)) -
            Number(isRainbowWildcard(b.card)),
        );
        for (const item of taken) this.place(state, source, item, color);
        break;
      }

      case "dealBreaker": {
        const set = target.properties.find(
          (s) => s.color === chosen.targetSetColor && isSetComplete(s),
        );
        if (!set) throw new Error("Target set not found");
        const { shack } = set;
        target.properties = target.properties.filter((s) => s !== set);
        this.tidy(target);
        note({
          kind: "dealBreaker",
          color: set.color,
          cards: shack ? [...set.cards, shack] : set.cards,
        });
        source.properties.push({
          color: set.color,
          cards: set.cards,
          house: null,
          hotel: null,
          shack,
        });
        this.tidy(source);
        break;
      }

      case "toughLuck": {
        const category = chosen.category as CardCategory;
        const cards = target.hand.filter((c) => cardCategory(c) === category);
        target.hand = target.hand.filter((c) => !cards.includes(c));
        source.hand.push(...cards);
        note({
          kind: "toughLuck",
          category,
          amount: cards.length,
          secret: { cards, for: [source.id, target.id] },
        });
        break;
      }

      case "unfairTrade": {
        const [mine, theirs] = [source.bank, target.bank];
        source.bank = theirs;
        target.bank = mine;
        note({ kind: "unfairTrade", cards: [...theirs], cardsBack: [...mine] });
        break;
      }

      default:
        throw new Error(`Cannot resolve ${action.type}`);
    }
    this.answered(state, action, target.id);
  }

}
