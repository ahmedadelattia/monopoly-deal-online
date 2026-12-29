// Read-only questions the table asks about the current state.
import {
  CardType,
  PropertyColor,
  completeSetCount,
  isSetComplete,
  mustAnswer,
  type Card,
  type ClientGameState,
  type ClientPlayer,
  type GameEvent,
  type GameSettings,
  type PendingAction,
  type PropertySet,
} from "../../types/game";
import type { Translations } from "../../i18n";
import { fmt } from "../../i18n/format";
import { validateActionCard } from "../../utils/card-validation";
import type { CardText } from "../../utils/card-text";

export const COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);

export const looseSets = (p: ClientPlayer) =>
  p.properties.filter((s) => !isSetComplete(s) && s.cards.length > 0);
export const looseCards = (p: ClientPlayer) => looseSets(p).flatMap((s) => s.cards);
export const fullSets = (p: ClientPlayer) => p.properties.filter(isSetComplete);

export const isOneAway = (p: ClientPlayer, s: GameSettings) =>
  completeSetCount(p, s.allowDuplicateSets) === s.setsToWin - 1;

export const setCards = (s: PropertySet): Card[] =>
  [...s.cards, s.house, s.hotel].filter((c): c is Card => !!c);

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

/** Colours a rainbow wildcard may take: any of them, started ones first. */
export function rainbowColors(card: Card, player: ClientPlayer, settings: GameSettings): PropertyColor[] {
  const all = (card.colors ?? []).filter((c) => c !== PropertyColor.Unassigned);
  const started = all.filter((c) => looseSets(player).some((s) => s.color === c));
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
};

export const isCharge = (a: PendingAction) =>
  a.type === "rent" || a.type === "debtCollector" || a.type === "birthday";

/** "you" as it stands at the start of a label. */
export const youSay = (you: string) => you.charAt(0).toUpperCase() + you.slice(1);

/** One event as a sentence. */
export function eventText(e: GameEvent, players: ClientPlayer[], text: CardText): string {
  const t = text.t.table;
  const who = (id?: string) => players.find((p) => p.id === id)?.name ?? text.t.prompts.someone;
  const v = { name: who(e.actorId), target: who(e.targetId), n: e.amount ?? e.cards?.length ?? 0 };
  switch (e.kind) {
    case "payment": return fmt(e.cards?.length ? t.evPaid : t.hasNothing, v);
    case "rentCharged": return fmt(t.evRent, v);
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
    case "won": return fmt(t.evWon, v);
    default: return "";
  }
}

/** What is at stake in a steal or swap that is still being answered. */
export function cardsAtStake(state: ClientGameState): { wanted: Card[]; offered: Card[] } {
  const a = state.turn?.pendingAction;
  const target = state.players.find((p) => p.id === a?.targetPlayerIds[0]);
  const source = state.players.find((p) => p.id === a?.sourcePlayerId);
  const pick = a?.selectedCards;
  if (!a || !target || !pick) return { wanted: [], offered: [] };
  if (a.type === "dealBreaker") {
    // The victim may hold two groups of one colour. Only a full one is taken.
    const same = target.properties.filter((s) => s.color === pick.targetSetColor);
    const set = same.find(isSetComplete) ?? same[0];
    return { wanted: set ? setCards(set) : [], offered: [] };
  }
  const all = (p?: typeof target) => p?.properties.flatMap((s) => s.cards) ?? [];
  return {
    wanted: all(target).filter((c) => c.id === pick.targetCardId),
    offered: all(source).filter((c) => c.id === pick.sourceCardId),
  };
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
    const stopped = action.sourcePlayerId === playerId ? ACTION_CARD[action.type] : CardType.JustSayNo;
    return fmt(x.blockedYou, { name: nameOf(answer.targetPlayerId), card: text.type(stopped) });
  }
  const name = nameOf(action.sourcePlayerId);
  if (isCharge(action)) return fmt(x.payTo, { name, n: action.amount ?? 0 });
  return fmt(action.type === "slyDeal" ? x.takesCard : action.type === "forceDeal" ? x.swapsCard : x.takesSet, { name });
}
