// Read-only questions the table asks about the current state.
import {
  CardType,
  PropertyColor,
  cardCategory,
  completeSetCount,
  isNoMercy,
  isRainbowWildcard,
  isSetComplete,
  mustAnswer,
  type Card,
  type ClientGameState,
  type ClientPlayer,
  type GameEvent,
  type GameSettings,
  type RentParts,
  type PendingAction,
  type PropertySet,
} from "../../types/game";
import type { ModeText, Translations } from "../../i18n";
import { fmt } from "../../i18n/format";
import { calculateRent } from "../../utils/rent-calculator";
import { validateActionCard } from "../../utils/card-validation";
import { isDual, isRent, type CardText } from "../../utils/card-text";
import { targetsIn } from "./no-mercy";

export const COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);

export const looseSets = (p: ClientPlayer) =>
  p.properties.filter((s) => !isSetComplete(s) && s.cards.length > 0);
export const looseCards = (p: ClientPlayer) => looseSets(p).flatMap((s) => s.cards);
export const fullSets = (p: ClientPlayer) => p.properties.filter(isSetComplete);

export const isOneAway = (p: ClientPlayer, s: GameSettings) =>
  completeSetCount(p, s.allowDuplicateSets) === s.setsToWin - 1;

export const setCards = (s: PropertySet): Card[] =>
  [...s.cards, s.house, s.hotel, s.shack].filter((c): c is Card => !!c);

/** Sets a House or Hotel can go on. */
export function buildableSets(p: ClientPlayer, type: CardType, settings: GameSettings) {
  return fullSets(p).filter(
    (s) =>
      s.color !== PropertyColor.Railroad && s.color !== PropertyColor.Utility &&
      (type === CardType.House
        ? !s.house
        : !s.hotel && (!settings.requireHouseBeforeHotel || !!s.house)),
  );
}

/** Why a card cannot be played as an action right now, or null. */
export function whyNot(card: Card, state: ClientGameState, playerId: string, t: Translations): string | null {
  const me = state.players.find((p) => p.id === playerId);
  if (card.type === CardType.House || card.type === CardType.Hotel) {
    if (me && buildableSets(me, card.type, state.settings).length > 0) return null;
    return card.type === CardType.House ? t.table.whyNoHouse : t.table.whyNoHotel;
  }
  if (isNoMercy(state.settings) && me) {
    const why = t.modes.why;
    if (isRent(card)) {
      const colors = isDual(card) ? (card.colors ?? []) : COLORS;
      return colors.some((c) => calculateRent(me, c) > 0) ? null : t.table.whyNoRent;
    }
    if (card.type === CardType.DealBreaker) return targetsIn(card, state, me).length ? null : t.table.whyNoFullSet;
    const reason = card.type === CardType.SuperSlyDeal ? why.marketCrash : why[card.type as keyof ModeText["why"]];
    return !reason || targetsIn(card, state, me).length ? null : reason;
  }
  // It only goes along with a rent card, which offers it as a box to tick.
  if (card.type === CardType.DoubleTheRent) return t.table.whyDouble;
  const reasons: Partial<Record<CardType, string>> = {
    [CardType.DealBreaker]: t.table.whyNoFullSet,
    [CardType.SlyDeal]: t.table.whyNothingToTake,
    [CardType.ForceDeal]: t.table.whyNothingToSwap,
    [CardType.RentDual]: t.table.whyNoRent,
    [CardType.RentWild]: t.table.whyNoRent,
  };
  const reason = reasons[card.type];
  if (!reason) return null;
  return validateActionCard(card, state, playerId, false).valid ? null : reason;
}

/** Colours a rainbow wildcard may take: any of them, started ones first. In
 *  No Mercy it only joins a colour that is started and not finished. */
export function rainbowColors(card: Card, player: ClientPlayer, settings: GameSettings): PropertyColor[] {
  const all = (card.colors ?? []).filter((c) => c !== PropertyColor.Unassigned);
  const real = (s: PropertySet) => s.cards.some((c) => !isRainbowWildcard(c));
  const started = all.filter((c) => looseSets(player).some((s) => s.color === c && (!isNoMercy(settings) || real(s))));
  if (isNoMercy(settings)) return [...started, PropertyColor.Unassigned];
  const colors = [...started, ...all.filter((c) => !started.includes(c))];
  return settings.wildcardFlipCountsAsMove ? colors : [...colors, PropertyColor.Unassigned];
}

export const ACTION_CARD: Record<PendingAction["type"], CardType> = {
  rent: CardType.RentDual,
  debtCollector: CardType.DebtCollector,
  birthday: CardType.Birthday,
  slyDeal: CardType.SlyDeal,
  forceDeal: CardType.ForceDeal,
  dealBreaker: CardType.DealBreaker,
  yoink: CardType.Yoink,
  forcedDebt: CardType.ForcedDebt,
  heist: CardType.Heist,
  marketCrash: CardType.MarketCrash,
  repossession: CardType.Repossession,
  superSlyDeal: CardType.SuperSlyDeal,
  taxCollector: CardType.TaxCollector,
  toughLuck: CardType.ToughLuck,
  unfairTrade: CardType.UnfairTrade,
};
/** The card behind a pending action. */
export const cardOf = (a: PendingAction): CardType => (a.type === "rent" && a.doubled ? CardType.DoubleRentDual : ACTION_CARD[a.type]);

export const isCharge = (a: PendingAction) =>
  a.type === "rent" || a.type === "debtCollector" || a.type === "birthday" || a.type === "yoink";

/** "Rent 4M + Shack 5M, doubled: 18M". Empty when there is nothing to add up. */
export function rentSum(parts: RentParts | undefined, amount: number, text: CardText): string {
  if (!parts) return "";
  const m = text.t.modes;
  const { base, house, hotel, shack, times = 1 } = parts;
  const rows: [string, number | undefined][] = [
    [text.type(CardType.RentDual), base], [text.type(CardType.House), house],
    [text.type(CardType.Hotel), hotel], [text.type(CardType.Shack), shack],
  ];
  const sum = rows.filter(([, n]) => n).map(([word, n]) => `${word} ${n}M`);
  if (sum.length < 2 && times === 1) return "";
  return fmt(times === 1 ? m.sumPlain : times === 2 ? m.sumDoubled : m.sumTwice, { sum: sum.join(" + "), n: amount });
}

/** "you" as it stands at the start of a label. */
export const youSay = (you: string) => you.charAt(0).toUpperCase() + you.slice(1);

/** One event as a sentence. */
export function eventText(e: GameEvent, players: ClientPlayer[], text: CardText): string {
  const t = text.t.table;
  const m = text.t.modes;
  const who = (id?: string) => players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  const v = { name: who(e.actorId), target: who(e.targetId), n: e.amount ?? e.cards?.length ?? 0 };
  switch (e.kind) {
    case "payment": return fmt(e.cards?.length ? t.evPaid : t.hasNothing, v);
    case "rentCharged": return [fmt(t.evRent, v), rentSum(e.parts, e.amount ?? 0, text)].filter(Boolean).join(". ");
    case "debtCharged": return fmt(t.evDebt, v);
    case "birthday": return fmt(t.evBirthday, v);
    case "slyDeal": return fmt(t.evTook, v);
    case "forceDeal": return fmt(t.evSwapped, v);
    case "dealBreaker": return fmt(t.evTookSet, v);
    case "justSayNo": return fmt(t.evSaidNo, v);
    case "played": return fmt(t.evPlayed, v);
    case "banked": return fmt(t.evBanked, v);
    case "discarded": return fmt(t.evDiscarded, { ...v, n: e.cards?.length ?? e.amount ?? 0 });
    case "drew": return fmt(t.evDrew, v);
    case "turnStarted": return fmt(text.t.ui.playersTurn, { ...v, turn: text.t.common.turn });
    case "debtTaken": return fmt(m.evChip, v);
    case "debtRepaid": return fmt(m.evRepaid, v);
    case "heist":
    case "marketCrash":
    case "superSlyDeal": return fmt(v.n === 1 ? t.evTook : m.evTookN, v);
    case "toughLuck": return fmt(v.n === 0 ? m.evFoundNone : v.n === 1 ? t.evTook : m.evTookN, v);
    case "unfairTrade": return fmt(m.evTrade, v);
    case "gaveAway": return fmt(m.evGave, v);
    case "won": return fmt(t.evWon, v);
    default: return "";
  }
}

/** What is at stake in an action that is still being answered: for one of its
 *  targets, or for all of them. Tough Luck only shows a target their own hand. */
export function cardsAtStake(state: ClientGameState, forId?: string): { wanted: Card[]; offered: Card[] } {
  const a = state.turn?.pendingAction;
  const target = state.players.find((p) => p.id === (forId ?? a?.targetPlayerIds[0]));
  const source = state.players.find((p) => p.id === a?.sourcePlayerId);
  const pick = a?.selectedCards;
  if (!a || !target) return { wanted: [], offered: [] };
  const wanted = (cards: Card[]) => ({ wanted: cards, offered: [] });
  const those = forId ? [target] : state.players.filter((p) => a.targetPlayerIds.includes(p.id) && !a.respondedPlayerIds.includes(p.id));
  const table = (p?: ClientPlayer) => p?.properties.flatMap((s) => s.cards) ?? [];
  switch (a.type) {
    case "dealBreaker": {
      // The victim may hold two groups of one colour. Only a full one is taken.
      const same = target.properties.filter((s) => s.color === pick?.targetSetColor);
      const set = same.find(isSetComplete) ?? same[0];
      return wanted(set ? setCards(set) : []);
    }
    case "heist": return wanted(those.flatMap((p) => p.bank.filter((c) => c.id === pick?.picks?.[p.id])));
    case "marketCrash": return wanted(those.flatMap((p) => table(p).filter((c) => c.id === pick?.picks?.[p.id])));
    case "superSlyDeal": return wanted(those.flatMap((p) => table(p).filter((c) => pick?.color && c.colors?.includes(pick.color))));
    case "toughLuck": return wanted((forId ? (target.hand ?? []) : []).filter((c) => cardCategory(c) === pick?.category));
    case "unfairTrade": return { wanted: target.bank, offered: source?.bank ?? [] };
    case "slyDeal":
    case "forceDeal":
      return { wanted: table(target).filter((c) => c.id === pick?.targetCardId), offered: table(source).filter((c) => c.id === pick?.sourceCardId) };
    default: return wanted([]);
  }
}

/** What happens to this target if they let it, in one sentence. */
export function stakeText(action: PendingAction, name: string, hits: number, text: CardText): string {
  const x = text.t.table;
  const m = text.t.modes;
  const pick = action.selectedCards;
  switch (action.type) {
    case "slyDeal": return fmt(x.takesCard, { name });
    case "forceDeal": return fmt(x.swapsCard, { name });
    case "dealBreaker": return fmt(x.takesSet, { name });
    case "forcedDebt": return fmt(m.wantsChip, { name });
    case "heist": return fmt(m.wantsBank, { name });
    case "marketCrash": return fmt(m.wantsProperty, { name });
    case "superSlyDeal": return fmt(m.wantsColor, { name, color: text.color(pick?.color ?? PropertyColor.Unassigned) });
    case "toughLuck": return `${fmt(m.wantsHand[pick?.category ?? "money"], { name })}${hits ? "" : ` ${m.noneOfThat}`}`;
    case "unfairTrade": return fmt(m.wantsTrade, { name });
    case "repossession": return m.wantsRepossession;
    case "taxCollector": return m.wantsTax;
    default: return "";
  }
}

/** What this player has to answer right now, in one line. */
export function answerTitle(state: ClientGameState, playerId: string, text: CardText): string {
  const x = text.t.table;
  const action = state.turn?.pendingAction;
  const answer = action && mustAnswer(action, playerId);
  if (!action || !answer) return "";
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  if (answer !== "action") {
    // A Just Say No aimed at this player's own card.
    const stopped = action.sourcePlayerId === playerId ? cardOf(action) : CardType.JustSayNo;
    return fmt(x.blockedYou, { name: nameOf(answer.targetPlayerId), card: text.type(stopped) });
  }
  const name = nameOf(action.sourcePlayerId);
  if (isCharge(action)) return fmt(x.payTo, { name, n: action.amount ?? 0 });
  return fmt(text.t.modes.plays, { name, card: text.type(cardOf(action)) });
}
