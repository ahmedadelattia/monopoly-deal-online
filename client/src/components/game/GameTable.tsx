import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  CardType,
  GamePhase,
  PropertyColor,
  TurnPhase,
  completeSetCount,
  isNoMercy,
  isSetComplete,
  mustAnswer,
  openChains,
  type Card,
  type ClientGameState,
  type ClientPlayer,
  type GameEvent,
} from "../../types/game";
import { History, Undo2 } from "lucide-react";
import { useSoundManager, useSoundSettings } from "../../hooks/useSoundManager";
import { useTurnTimer } from "../../hooks/useTurnTimer";
import { useGameStore } from "../../hooks/useGameStore";
import { useBox } from "../../hooks/useBox";
import { useDeliveries } from "../../hooks/useDeliveries";
import { useHoldings } from "../../hooks/useHoldings";
import { useHouse } from "../../hooks/useHouse";
import { useHaptics } from "../../hooks/useHaptics";
import { useHeldPlays, type HeldPlay } from "../../hooks/useHeldPlays";
import { useHandLimit } from "../../hooks/useHandLimit";
import { isPhone, pickLayout } from "../../hooks/useLayout";
import { useModalParam } from "../../hooks/useModalParam";
import { usePointerCardDrag } from "../../hooks/usePointerCardDrag";
import type { TouchDropSpec } from "../../utils/drop-zone";
import { HouseView } from "../../utils/house-view";
import { isProperty, isRainbow, isRent, useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { textWidth } from "../../utils/fit-text";
import { DevTools } from "../dev/DevTools";
import { CreditsModal } from "../common/CreditsModal";
import { GameRulesModal } from "../common/GameRulesModal";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { FitText } from "../cards/FitText";
import { Chips, ChipsSheet } from "./Chips";
import { DeliveryScene } from "./DeliveryScene";
import { EventLog } from "./EventLog";
import { ReceiptStrip } from "./ReceiptStrip";
import { RequestBoard } from "./RequestBoard";
import { ColorPicker } from "./ColorPicker";
import { EndGameSummary } from "./EndGameSummary";
import { GameMenu } from "./GameMenu";
import { Hand } from "./Hand";
import { Holdings } from "./Holdings";
import { HouseRow } from "./HouseRow";
import { Houses } from "./Houses";
import { PickPanel } from "./PickPanel";
import { AnyColorSheet, PicksSheet } from "./PickSheets";
import type { GiveAway } from "./GiveAwaySheet";
import type { Picking } from "./Pile";
import { ColorSheet, GroupSheet } from "./PlaySheet";
import { ResponseSheet } from "./ResponseSheet";
import { SettingsPanel } from "./SettingsPanel";
import { ShareModal } from "./ShareModal";
import { StatusStrip, type TurnView } from "./StatusStrip";
import { aimPayload, doublersFor, needsOf, presetAim, rentNow, targetsFor, type Aim, type Play } from "./aim";
import { MIN_CARD, foldedHeight, topsHeight, wholeHeight } from "./holdings";
import { houseRoom, houseTrim, housesAcross } from "./house-size";
import { rackLayout, type Rack } from "./rack";
import { debtsDue } from "./no-mercy";
import { answerTitle, cardOf, setCards, whyNot } from "./rules";

interface GameTableProps {
  gameState: ClientGameState;
  /** Empty for spectators: they match no player, so no hand is shown. */
  playerId: string;
  isSpectating?: boolean;
  sessionStats?: { wins: number; losses: number; streak: number; gamesPlayed: number };
  onPlayToBank: (cardId: string) => void;
  onPlayToProperty: (cardId: string, color: PropertyColor, groupWithUnassigned?: boolean, createNewSet?: boolean) => void;
  onPlayAction: (payload: Record<string, unknown>) => void;
  onRearrangeProperty?: (cardId: string, toColor: PropertyColor, createNewSet?: boolean) => void;
  onAssignReceivedWildcard?: (cardId: string, color: PropertyColor) => void;
  onEndTurn: () => void;
  onDiscardCards: (cardIds: string[]) => void;
  onPayWithCards: (cardIds: string[]) => void;
  onJustSayNo: () => void;
  onAcceptAction: () => void;
  /** No Mercy only. */
  onRepayDebt?: (holderId: string, cardId: string) => void;
  /** Without a play the card goes to the bank. */
  onUseReceived?: (play?: Record<string, unknown>) => void;
  onGiveAway?: (gift: GiveAway) => void;
  onRematch?: () => void;
  onReturnToLobby?: () => void;
  onGoHome?: () => void;
  onResign?: () => void;
  musicControls?: { isPlaying: boolean; onToggle: () => void; onNext: () => void };
  onDevInjectCard?: (cardType: CardType, targetPlayerId: string, colors?: PropertyColor[]) => void;
  onDevGiveCompleteSet?: (color: PropertyColor, targetPlayerId: string) => void;
  onDevSetMoney?: (amount: number, targetPlayerId: string) => void;
}

export function GameTable(props: GameTableProps) {
  const { gameState, playerId, sessionStats } = props;
  const { modal, open, close } = useModalParam();
  if (gameState.phase === GamePhase.Finished) {
    return (
      <>
        <EndGameSummary
          players={gameState.players} winnerId={gameState.winner} currentPlayerId={playerId}
          settings={gameState.settings} gameSeed={gameState.startedAt ?? gameState.id}
          gameStartedAt={gameState.startedAt} sessionStats={sessionStats}
          onRematch={props.onRematch} onReturnToLobby={props.onReturnToLobby}
          onGoHome={props.onGoHome} onShare={() => open("share")}
        />
        <ShareModal isOpen={modal === "share"} onClose={close} gameState={gameState} playerId={playerId} sessionStats={sessionStats} />
      </>
    );
  }
  return <LiveTable {...props} />;
}

const FRESH: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "banked", "played", "debtRepaid", "heist", "marketCrash", "superSlyDeal", "toughLuck", "unfairTrade", "gaveAway"];
/** Height of the row of names. */
const TABS = 76;
/** The road, and what it adds while I hold too many cards. Only deliveries and
 *  requests, which pass by themselves, open over the houses. */
const ROAD = 66;
const ROAD_MORE = 48;
const LOT_HEAD = 24;
const LOT_PAD = 12;
const HAND_PAD = 14;

function LiveTable({
  gameState: live, playerId, isSpectating = false, onPlayToBank, onPlayToProperty, onPlayAction,
  onRearrangeProperty, onAssignReceivedWildcard, onEndTurn, onDiscardCards, onPayWithCards, onJustSayNo,
  onAcceptAction, onRepayDebt, onUseReceived, onGiveAway, onGoHome, onResign, musicControls, onDevInjectCard, onDevGiveCompleteSet, onDevSetMoney,
}: GameTableProps) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const m = t.modes;
  const [rootRef, root] = useBox<HTMLElement>(window.innerWidth, window.innerHeight);
    const { modal, open: openModal, close: closeModal } = useModalParam();
  const { sfxEnabled, toggleSfx } = useSoundSettings();
  const { play } = useSoundManager();
  const setToast = useGameStore((s) => s.setToast);
  const undoPlays = useGameStore((s) => s.undoPlays);
  const { haptic } = useHaptics();
  const liveBusy = live.turn?.phase === TurnPhase.ActionPending || !!live.turn?.pendingAction || !!live.turn?.receivedCard
    || !!live.turn?.pendingWildcardAssignment || !!live.turn?.pendingWildcardAssignments?.length;
  // Everything below sees a play as made, also while it can still be undone.
  const { state, held, hold: holdPlay, flush, undo } = useHeldPlays({
    live, playerId, wait: undoPlays, ready: live.turn?.playerId === playerId && !liveBusy, onLate: () => setToast(live.turn?.playerId === playerId ? x.othersAnswering : x.notYourTurn),
  });

  const { turn, settings } = state;
  const meIndex = state.players.findIndex((p) => p.id === playerId);
  const me = meIndex >= 0 ? state.players[meIndex] : undefined;
  // Seated order, starting with whoever plays after you.
  const others = me ? [...state.players.slice(meIndex + 1), ...state.players.slice(0, meIndex)] : state.players;
  const hand = useMemo(() => me?.hand ?? [], [me]);
  const [houses] = useState(() => new HouseView());
  const place = useHouse(houses);
  const pending = turn?.pendingAction;
  const assignments = turn?.pendingWildcardAssignments ?? (turn?.pendingWildcardAssignment ? [turn.pendingWildcardAssignment] : []);
  const myAssignment = assignments.find((a) => a.playerId === playerId);
  const isMyTurn = !!me && turn?.playerId === playerId;
  // A card that repaid a debt has to be used by whoever got it, whoever's turn it is.
  const handedOver = turn?.receivedCard ?? null;
  const received = me && handedOver?.playerId === playerId ? handedOver : null;
  const busy = turn?.phase === TurnPhase.ActionPending || !!pending || assignments.length > 0 || !!handedOver;
  const canAct = isMyTurn && !busy;
  const debts = canAct ? [...new Set(debtsDue(state, me))] : [];

  const left = Math.max(0, settings.movesPerTurn - (turn?.cardsPlayed ?? 0));
  const handLimit = useHandLimit(state, playerId);
  const { excess } = handLimit;

  const mode = me ? pickLayout(root.width, root.height, others.length) : "stack";
  const side = mode === "side";
  const wide = mode === "wide";
  // Width of the road, and of my lot and my hand below it.
  const nearWidth = side ? Math.round(Math.max(Math.min(330, root.width * 0.52), root.width * 0.44)) : root.width;
  const lotSpan = wide ? Math.round(root.width / 2) : nearWidth;
  const handSpan = wide ? root.width - lotSpan : nearWidth;
  const low = root.height < (side ? 420 : 660);
  const phone = isPhone(root.width, root.height);
  const across = phone ? 1 : housesAcross(side ? root.width - nearWidth : root.width, others.length);
  // With everyone in sight a row of names would only repeat the houses.
  const rich = across >= others.length && !phone;
  const inFront = across >= others.length ? others : Array.from({ length: across }, (_, i) => others[HouseView.seat(place + i, others.length)]);

  // Choices below belong to one turn, so they carry the turn they were made in
  // and expire with it.
  const turnKey = `${turn?.playerId}:${isMyTurn}`;
  const [plan, setPlay] = useState<Play | null>(null);
  const [sheet, setSheet] = useState<{ key: string; card: Card; kind: "play" | "group" | "recolor" } | null>(null);
  const [trash, setTrash] = useState<{ key: string; ids: string[] } | null>(null);
  const [looking, setLooking] = useState<{ title: string; ids: string[]; owner: string } | null>(null);
  const [dragging, setDragging] = useState<Card | null>(null);
  const [nope, setNope] = useState<string | null>(null);
  const [chipsOf, setChipsOf] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showDev, setShowDev] = useState(false);
  const [showLog, setShowLog] = useState(false);

  // Free, unless the table plays with flips that cost a play.
  const canMoveWilds = canAct && !!onRearrangeProperty && (left > 0 || !settings.wildcardFlipCountsAsMove);
  const discarding = canAct && handLimit.isDiscarding;
  // Discarding can be called off, to play more cards or move wildcards.
  const onCancelDiscard = discarding
    ? () => { handLimit.cancelDiscard(); setTrash(null); }
    : undefined;
  const chosen = (trash?.key === turnKey ? trash.ids : []).filter((id) => hand.some((c) => c.id === id));
  const look = (card: Card): Play => {
    const targets = me && targetsFor(card, state, me);
    const aim = me && targets ? presetAim(card, targets, state) : {};
    return { key: turnKey, id: card.id, stage: "look", aim: isRent(card) ? { ...aim, color: aim.color ?? targets?.rents[0]?.color } : aim, doublers: [] };
  };
  const inPlay = ((): Play | null => {
    if (received) return plan?.id === received.card.id ? plan : look(received.card);
    if (discarding || !plan) return null;
    if (debts.length) return plan.key === turnKey ? { ...plan, stage: "repay" } : null;
    if (plan.stage === "repay" || (plan.stage === "aim" && (plan.key !== turnKey || !canAct))) return null;
    return plan;
  })();
  const picked = received ? received.card : inPlay ? (hand.find((c) => c.id === inPlay.id) ?? null) : null;
  const repayTo = debts.find((id) => id === inPlay?.aim.player) ?? debts[0];
  const sheetCard = sheet && sheet.key === turnKey && canAct ? sheet : null;

  const seconds = useTurnTimer(
    handedOver?.expiresAt ?? pending?.responseExpiresAt ?? turn?.expiresAt ?? null, turn?.pausedTimeLeft ?? null, state.serverNow, play,
  );

  const fresh = useMemo(() => {
    const recent = (state.events).filter((e) => FRESH.includes(e.kind)).slice(-3);
    return new Set(recent.flatMap((e) => (e.cards ?? []).map((c) => c.id)));
  }, [state.events]);

  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? t.prompts.someone;

  const refuse = (card: Card, reason: string) => {
    setToast(reason);
    setNope(card.id);
    play("error");
    setTimeout(() => setNope(null), 300);
  };

  const blocked = (card: Card): string | null => {
    if (received?.card.id === card.id) return whyNot(card, state, playerId, t);
    if (!isMyTurn) return x.notYourTurn;
    if (busy) return x.othersAnswering;
    if (left === 0) return fmt(x.noPlaysWhy, { end: t.game.endTurn });
    return card.type === CardType.JustSayNo ? null : whyNot(card, state, playerId, t);
  };

  const hold = (move: HeldPlay) => {
    play(move.as === "bank" || move.as === "property" ? "cardPlay" : "actionPlayed");
    haptic("play");
    holdPlay(move);
    // With the turn about to run out there is no second to spare.
    if (seconds !== null && seconds <= 2) flush();
  };
  const takeBack = () => setPlay(undo()?.back ?? null);

  const bank = (card: Card) => {
    setPlay(null);
    if (received?.card.id === card.id) onUseReceived?.();
    else hold({ cards: [card], as: "bank", back: picked?.id === card.id ? inPlay : null, run: () => onPlayToBank(card.id) });
  };
  const lay = (card: Card, color: PropertyColor) => {
    setPlay(null);
    hold({ cards: [card], as: "property", color, run: () => onPlayToProperty(card.id, color) });
  };

  /** Play a card, asking first for anything it still needs. */
  const playCard = (card: Card) => {
    const reason = blocked(card);
    if (reason) return refuse(card, reason);
    if (card.type === CardType.Money || card.type === CardType.JustSayNo) return bank(card);
    if (card.type === CardType.Property && card.colors?.[0]) {
      return lay(card, card.colors[0]);
    }
    const now: Partial<Record<CardType, string>> = {
      [CardType.PassGo]: "passGo", [CardType.Birthday]: "birthday", [CardType.PassGoGoGo]: "passGoGoGo", [CardType.GoAgain]: "goAgain",
    };
    if (now[card.type]) return act(card, { action: now[card.type], cardId: card.id });
    if (card.type === CardType.PropertyWildcard) return setSheet({ key: turnKey, card, kind: "play" });
    if (!me) return;
    const targets = targetsFor(card, state, me);
    // Dropped on the table without being picked first.
    const current = picked?.id === card.id && inPlay ? inPlay : { ...look(card), stage: isRent(card) ? "look" as const : "aim" as const };
    const aim = current.aim;
    const needs = needsOf(card, state);
    const payload = aimPayload(card, aim, targets, state);
    if (payload && (current.stage === "aim" || !needs.includes("player") || targets.players.length === 1) && picked?.id === card.id) return send(card, current, payload);
    setPlay({ ...current, stage: picked?.id === card.id ? "aim" : current.stage });
    // Start at a house where there is something to choose.
    const useful = (p: ClientPlayer) => (needs.includes("theirs") ? targets.cards : needs.includes("theirSet") ? targets.sets : targets.players.map((player) => ({ player }))).some((o) => o.player.id === p.id);
    if (needs.some((n) => n === "theirs" || n === "theirSet" || n === "player") && !inFront.some(useful)) {
      const seat = others.findIndex(useful);
      if (seat >= 0) houses.jump(seat, others.length, across);
    }
  };

  const act = (card: Card, payload: Record<string, unknown>, back: Play | null = look(card), doublers: string[] = []) => {
    setPlay(null);
    if (received?.card.id === card.id) return onUseReceived?.(payload);
    const building = card.type === CardType.House || card.type === CardType.Hotel || card.type === CardType.Shack;
    hold({
      cards: [card, ...hand.filter((c) => doublers.includes(c.id))], as: building ? "building" : "used", color: payload.setColor as PropertyColor | undefined, back,
      run: () => {
        doublers.forEach((id) => onPlayAction({ action: "doubleTheRent", cardId: id }));
        onPlayAction(payload);
      },
    });
  };
  const send = (card: Card, from: Play, payload: Record<string, unknown>) => act(card, payload, from, from.doublers);

  /** Nothing is left to choose, so a tap is enough: the message to send, or
   *  true for a card that is always played the same way. */
  const oneWay = (card: Card): Record<string, unknown> | boolean => {
    if (!canAct || debts.length || blocked(card) || !me) return false;
    if (card.type === CardType.Money || card.type === CardType.Property || card.type === CardType.PropertyWildcard) return true;
    // Banking it is the other way to play it. Undo offers that, and without undo the card has to ask.
    if (!undoPlays || card.type === CardType.JustSayNo) return false;
    if (card.type === CardType.PassGo || card.type === CardType.Birthday || card.type === CardType.PassGoGoGo || card.type === CardType.GoAgain) return true;
    if (isRent(card) && doublersFor(state, me).length) return false;
    const targets = targetsFor(card, state, me);
    return aimPayload(card, presetAim(card, targets, state), targets, state) ?? false;
  };
  /** From choosing back to the card itself. */
  const stepBack = () => setPlay((p) => p && { ...p, stage: "look" });

  const tapCard = (card: Card) => {
    if (received) return refuse(card, fmt(m.receivedFrom, { name: nameOf(received.fromPlayerId) }));
    if (discarding) {
      const ids = chosen.includes(card.id)
        ? chosen.filter((id) => id !== card.id)
        : chosen.length < excess ? [...chosen, card.id] : [...chosen.slice(1), card.id];
      setTrash({ key: turnKey, ids });
      return;
    }
    if (picked?.id !== card.id) {
      // The last play may still change what this card can do.
      const unsettled = held?.as === "used";
      flush();
      const way = unsettled ? false : oneWay(card);
      if (way === true) return playCard(card);
      if (way) return act(card, way);
      return setPlay(look(card));
    }
    setPlay(null);
  };

  const endTurn = () => {
    setPlay(null);
    // Others may have to answer it, or it may bring new cards. See that first.
    const unsettled = held?.as === "used";
    flush();
    if (unsettled) return;
    if (excess > 0) handLimit.startDiscard();
    else onEndTurn();
  };
  const discard = () => {
    onDiscardCards(chosen);
    // After Go Again the next turn starts by itself, and must not be ended.
    if (!turn?.goAgain) onEndTurn();
    setTrash(null);
  };

  const drop = useCallback((card: Card, spec: TouchDropSpec, fromTable: boolean) => {
    if (fromTable) {
      if (spec.kind === "set") onRearrangeProperty?.(card.id, spec.color as PropertyColor);
      else if (spec.kind === "new-set") setSheet({ key: turnKey, card, kind: "recolor" });
      return;
    }
    const reason = blocked(card);
    if (spec.kind === "new-set" && card.type === CardType.Shack) return playCard(card);
    if (spec.kind === "bank") {
      if (!isMyTurn || busy || left === 0) return refuse(card, reason ?? x.notYourTurn);
      if (isProperty(card)) return refuse(card, x.noBankProperty);
      return bank(card);
    }
    if (reason) return refuse(card, reason);
    if (spec.kind === "new-set" || !(isProperty(card) || card.type === CardType.House || card.type === CardType.Hotel)) return playCard(card);
    const color = spec.color as PropertyColor;
    if (card.type === CardType.House || card.type === CardType.Hotel) {
      return act(card, { action: card.type === CardType.House ? "house" : "hotel", cardId: card.id, setColor: color }, null);
    }
    if (color === PropertyColor.Unassigned && !isRainbow(card)) return setSheet({ key: turnKey, card, kind: "group" });
    if (card.colors?.includes(color) || isRainbow(card)) {
      return lay(card, color);
    }
    refuse(card, text.describe(card));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, turnKey, held, undoPlays, seconds !== null && seconds <= 2]);

  const handDrag = usePointerCardDrag({
    onDrop: (card, spec) => drop(card, spec, false),
    onDragStart: (card) => { setPlay(null); setDragging(card); },
    onDragEnd: () => setDragging(null),
  });
  const wildDrag = usePointerCardDrag({
    onDrop: (card, spec) => drop(card, spec, true),
    onDragStart: setDragging,
    onDragEnd: () => setDragging(null),
  });
  const dragCard = (e: PointerEvent, card: Card) => {
    if (canAct && !discarding && !debts.length) handDrag.startDrag(e, card);
  };

  // Whose move is it?
  const waitingOn = pending ? state.players.filter((p) => mustAnswer(pending, p.id)).map((p) => p.id) : handedOver ? [handedOver.playerId] : assignments.map((a) => a.playerId);
  // And for what the others are waiting.
  const why = pending ? fmt(m.plays, { name: nameOf(pending.sourcePlayerId), card: text.type(cardOf(pending)) })
    : handedOver ? fmt(m.waitReceived, { from: nameOf(handedOver.fromPlayerId) }) : assignments.length ? m.waitColor : "";
  const iMustAnswer = !!pending && !!me && mustAnswer(pending, me.id) !== null;
  let view: TurnView;
  if (iMustAnswer) view = { kind: "answer", title: answerTitle(state, me.id, text) };
  else if (received) view = { kind: "answer", title: fmt(m.receivedFrom, { name: nameOf(received.fromPlayerId) }) };
  else if (busy && waitingOn.length > 0) view = { kind: "waiting", names: waitingOn.map(nameOf), why };
  else if (!isMyTurn) view = { kind: "theirs", name: nameOf(turn?.playerId ?? "") };
  else if (debts.length > 0) view = { kind: "repay", picked: !!picked, names: debts.map(nameOf), left, total: settings.movesPerTurn };
  else if (discarding) view = { kind: "discard", excess, chosen: chosen.length, left };
  else if (excess > 0) view = { kind: "over", left, total: settings.movesPerTurn, count: hand.length, max: settings.maxHandSize };
  else view = { kind: "mine", left, total: settings.movesPerTurn };

  const mySets = me?.properties.filter((s) => s.cards.length > 0) ?? [];
  const { delivery, receipt } = useDeliveries(live, iMustAnswer, playerId);
  const resigned = me?.connected === false;
  const answerKey = pending ? `${pending.type}${pending.sourcePlayerId}${openChains(pending).map((c) => c.depth).join()}` : "";

  // The house in front goes to whoever is playing, but never while this
  // player is touching, choosing or paying, nor after they chose a house.
  const occupied = !!picked || !!chipsOf || !!sheetCard || !!looking || iMustAnswer || !!myAssignment || showMenu || showLog || !!modal;
  const actor = others.findIndex((p) => p.id === (pending && pending.sourcePlayerId !== playerId ? pending.sourcePlayerId : turn?.playerId));
  const turnMark = `${turn?.playerId}:${state.events.filter((e) => e.kind === "turnStarted").at(-1)?.id ?? 0}`;
  useEffect(() => {
    houses.busy(occupied);
    houses.follow(actor, others.length, turnMark, across);
  }, [houses, occupied, actor, others.length, turnMark, across]);

  // Sizes. Whole cards come first, in every house and on my lot, and a house
  // that can show them gets the height it needs for that. All of this depends
  // on the game and not on the house in front, so nothing jumps while swiping.
  const handWidth = handSpan - 20;
  const lotWidth = lotSpan - 20;
  const lotTrim = LOT_HEAD + LOT_PAD;
  const steadyRoad = ROAD + (wide ? 0 : view.kind === "over" || view.kind === "repay" ? (low ? (side ? 26 : 34) : ROAD_MORE) : view.kind === "discard" ? ROAD_MORE : 0);
  // A receipt gets its row from the hand alone, so for those few seconds
  // nobody's cards move or fold.
  const road = wide || !receipt || view.kind === "discard" ? steadyRoad : Math.max(steadyRoad, ROAD + (side && low ? 40 : ROAD_MORE));
  const street = root.width - (side ? nearWidth : 0);
  const fits = (measure: typeof wholeHeight, p: ClientPlayer, width: number, trim: number) =>
    measure(p.properties, p.bank, width, text.name, `${t.common.bank} 10M`) + trim;
  const inHouse = (measure: typeof wholeHeight) => others.map((p) => fits(measure, p, houseRoom(street, others.length, across), houseTrim(low, rich)));
  const onLot = (measure: typeof wholeHeight) => (me ? fits(measure, me, lotWidth, lotTrim) : 0);
  const above = root.height - (me ? steadyRoad : road) - (side || rich ? 0 : TABS);
  const maxCard = side || wide ? (root.height > 900 ? 176 : 140) : root.width > 600 ? 124 : 100;
  const rackAt = (share: number, tops = false) => rackLayout(hand, handWidth, root.height * share, maxCard, text.name, tops);
  const freeWith = (r: Rack) => above - (me ? r.height + HAND_PAD : 0);

  const wholes = inHouse(wholeHeight);
  const tops = inHouse(topsHeight);
  const lotWhole = onLot(wholeHeight);
  const lotTops = onLot(topsHeight);
  let rack = rackAt(!side ? 0.235 : low && steadyRoad > ROAD ? 0.29 : 0.36);
  if (wide && me) {
    // Beside each other, my lot and my hand share the height they need.
    const wanted = Math.max(0, ...wholes.filter((h) => h <= above - Math.min(lotWhole, lotTops)), ...tops.filter((h) => h <= above * 0.68));
    const height = Math.min(Math.max(above * 0.3, above - wanted), Math.max(lotWhole, above * 0.36));
    rack = rackLayout(hand, handWidth, height - HAND_PAD, maxCard, text.name);
  } else if (!side && me) {
    const roomy = [0.235, 0.215, 0.195].map((share) => rackAt(share)).find((r) => Math.max(...wholes) + lotWhole <= freeWith(r));
    if (roomy) rack = roomy;
    // When someone has so much that even card tops would not fit above or
    // below a full hand, the hand steps back to its tops.
    else if (Math.max(...tops) > freeWith(rack) * 0.57 || lotTops > freeWith(rack) * 0.56) rack = rackAt(0.146, true);
  }
  const free = wide ? above : freeWith(rack);
  if (me && road > steadyRoad) {
    const rest = rack.height - (road - steadyRoad);
    rack = rackLayout(hand, handWidth, rest, maxCard, text.name, rest < root.height * 0.16);
  }
  const handHeight = me ? rack.height + HAND_PAD : 0;
  const lotLeast = Math.min(lotWhole, lotTops);
  const keep = Math.min(free * 0.72, Math.max(...tops, ...wholes.filter((h) => h <= free - lotLeast)));
  const lotRoom = side ? free : Math.max(free * 0.3, Math.min(free - keep, Math.max(free * (wide ? 0.36 : 0.43), lotWhole)));
  // Card tops may take what the houses leave, and past that whatever stops my
  // own things from being cut while there is a house to scroll in.
  const lotMost = side ? free : Math.max(lotRoom, Math.min(lotTops, free - keep), Math.min(onLot(foldedHeight), free * (low ? 0.55 : 0.63)));
  const lot = useHoldings(mySets, me?.bank ?? [], {
    width: lotWidth, height: lotRoom - lotTrim, tall: lotMost - lotTrim,
    max: wide ? 180 : side ? Math.min(220, Math.round(free * 0.36)) : root.width > 600 ? 120 : 92, min: MIN_CARD, bankAside: true,
  });
  const lotOwn = side ? free : Math.min(Math.max(lot.height, 60) + lotTrim, lotMost);
  const lotHeight = wide ? Math.max(lotOwn, handHeight) : lotOwn;

  // Picking a target happens on the real cards.
  const targets = picked && me ? targetsFor(picked, state, me) : null;
  const aiming = inPlay?.stage === "aim" && picked && targets ? { card: picked, targets, needs: needsOf(picked, state) } : null;
  // These ask in a sheet of their own.
  const asking = aiming?.needs.includes("picks") ? "picks" : aiming?.needs.includes("anyColor") ? "color" : null;
  const front = inFront[0];
  const aim: Aim = aiming?.needs.includes("player") && !inPlay?.aim.player
    ? { ...inPlay?.aim, player: across === 1 && aiming.targets.players.some((p) => p.id === front?.id) ? front?.id : undefined }
    : (inPlay?.aim ?? {});
  const payload = aiming ? aimPayload(aiming.card, aim, aiming.targets, state) : null;
  const setAim = (change: Aim) => setPlay((p) => p && { ...p, aim: { ...p.aim, ...change } });
  /** A tap on the table. The one that completes the choice also plays the card. */
  const choose = (change: Aim) => {
    const next = { ...inPlay?.aim, ...change };
    const ready = aiming && !aiming.needs.includes("category") ? aimPayload(aiming.card, next, aiming.targets, state) : null;
    if (ready && inPlay && aiming) send(aiming.card, inPlay, ready);
    else setAim(change);
  };
  const pickFor = (p: ClientPlayer): Picking | undefined => {
    if (!aiming) return undefined;
    if (aiming.needs.includes("theirs")) {
      const can = new Set(aiming.targets.cards.find((o) => o.player.id === p.id)?.cards.map((c) => c.id));
      return {
        card: (c) => can.has(c.id), chosen: new Set(aim.theirs ? [aim.theirs] : []), onCard: (c) => choose({ theirs: c.id }),
        why: (s) => (isSetComplete(s) ? x.safeSet : x.noTake),
      };
    }
    if (aiming.needs.includes("theirSet")) {
      const can = aiming.targets.sets.find((o) => o.player.id === p.id)?.sets ?? [];
      return {
        set: (s) => can.some((o) => o.color === s.color) && isSetComplete(s), chosen: new Set(aim.player === p.id && aim.color ? [`set:${aim.color}`] : []),
        onSet: (s) => choose({ player: p.id, color: s.color }), why: (s) => (isSetComplete(s) ? x.noTake : x.notFull),
      };
    }
    return undefined;
  };
  // With several houses in sight a person is picked by tapping their house.
  const chooseFor = (p: ClientPlayer) => {
    if (across === 1 || !aiming?.needs.includes("player") || !aiming.targets.players.some((o) => o.id === p.id)) return undefined;
    return { on: aim.player === p.id, onChoose: () => choose({ player: p.id }) };
  };
  const pickMine: Picking | undefined = aiming?.needs.includes("mine") ? {
    card: (c) => aiming.targets.myCards.some((o) => o.id === c.id), chosen: new Set(aim.mine ? [aim.mine] : []), onCard: (c) => choose({ mine: c.id }), why: () => x.safeSet,
  } : aiming?.needs.includes("mySet") ? {
    set: (s) => aiming.targets.mySets.includes(s), chosen: new Set(aim.color ? [`set:${aim.color}`] : []), onSet: (s) => choose({ color: s.color }),
    why: (s) => (aiming.card.type === CardType.Shack ? (s.shack ? m.hasShack : x.noTake) : isSetComplete(s) ? x.fullSet : x.notFull),
  } : undefined;
  const cardNamed = (id?: string) => {
    const card = state.players.flatMap((p) => p.properties.flatMap((s) => s.cards)).find((c) => c.id === id);
    return card ? text.name(card) : "";
  };
  let help = "";
  let confirm: string | null = null;
  if (aiming) {
    const type = aiming.card.type;
    const v = { name: nameOf(aim.player ?? ""), card: type === CardType.DealBreaker ? text.color(aim.color ?? PropertyColor.Unassigned) : cardNamed(aim.theirs), mine: cardNamed(aim.mine) };
    const toPay = type === CardType.DebtCollector || type === CardType.RentWild || type === CardType.Yoink;
    help = type === CardType.ToughLuck ? m.aimTough : type === CardType.Shack ? m.aimShack : aiming.needs.includes("player") && !toPay ? m.aimAny : aiming.needs.includes("mine") && !aim.mine ? x.aimMine : aiming.needs.includes("theirs") ? (rich ? x.tapCard : x.aimCard) : aiming.needs.includes("theirSet") ? (rich ? x.tapSet : x.aimSet) : aiming.needs.includes("mySet") ? x.helpBuild : across > 1 ? x.tapPlayer : x.aimPlayer;
    if (payload) {
      confirm = type === CardType.SlyDeal || type === CardType.DealBreaker ? fmt(x.takeIt, v)
        : type === CardType.ForceDeal ? fmt(x.swapIt, v)
          : type === CardType.Yoink ? fmt(x.chargeWho, { ...v, n: 10 })
          : aiming.needs.includes("player") && !toPay ? fmt(m.playOn, v)
          : type === CardType.DebtCollector ? fmt(x.chargeWho, { ...v, n: 5 })
            : type === CardType.RentWild && inPlay ? fmt(x.chargeWho, { ...v, n: rentNow(state, aiming.targets, inPlay) }) : x.play;
    }
  }
  const openCards = (title: string, cards: Card[], owner: ClientPlayer) => setLooking({ title, ids: cards.map((c) => c.id), owner: owner.id });
  const owner = state.players.find((p) => p.id === looking?.owner);
  const inspected = owner ? [...owner.bank, ...owner.properties.flatMap(setCards)].filter((c) => looking?.ids.includes(c.id)) : [];

  const logButton = (width: number) => (
    <button type="button" className="log-btn" onClick={() => setShowLog(true)}>
      <History size={16} aria-hidden="true" /><FitText font="--font-ui" weight={600} width={Math.min(width - 24, textWidth(x.log, 14) + 6)} height={LOT_HEAD - 3} max={14} min={10} maxLines={1}>{x.log}</FitText>
    </button>
  );

  return (
    <main
      ref={rootRef} className="table-root h-dynamic-screen no-text-select" data-arrange={mode} data-watching={!me || undefined}
      style={{ "--near": `${nearWidth}px`, "--lot-span": `${lotSpan}px`, "--below": `${lotHeight}px` } as React.CSSProperties}
      onKeyDown={(e: KeyboardEvent) => { if (e.key === "Escape") setPlay(null); }}
    >
      <div className="t-street">
        {!rich && <HouseRow state={state} players={others} shown={inFront.map((p) => p.id)} joined={across === 1} delivery={delivery} onGo={(seat) => houses.jump(seat, others.length, across)} />}
        <Houses state={state} players={others} view={houses} across={across} low={low} rich={rich} delivery={delivery} fresh={fresh} pickFor={aiming ? pickFor : undefined} chooseFor={aiming ? chooseFor : undefined} onOpen={openCards} onChips={isNoMercy(settings) ? (p) => setChipsOf(p.id) : undefined} />
      </div>

      <div className="t-road on-lot" style={{ height: road, "--road-h": `${road}px` } as React.CSSProperties} data-low={(side && low) || undefined}><div className="road-in">
        <StatusStrip
          more={road - ROAD} inline={wide} aside={me ? undefined : logButton(130)} width={nearWidth} view={view} seconds={seconds} multiplier={turn?.rentMultiplier ?? 1} badge={isSpectating ? t.spectate.badge : undefined}
          receipt={receipt && <ReceiptStrip receipt={receipt} state={state} playerId={playerId} width={wide ? root.width * 0.7 - 210 : nearWidth - 16} height={wide ? 46 : road - ROAD - 4} />}
          onEndTurn={endTurn} onDiscard={discard} onBack={onCancelDiscard} onMenu={() => setShowMenu(true)}
        />
        {!iMustAnswer && <RequestBoard state={state} playerId={playerId} />}
        {delivery && <DeliveryScene key={delivery.id} delivery={delivery} state={state} playerId={playerId} low={(side && low) || wide} big={side && root.height > 600 ? 84 : wide ? 72 : 66} />}
      </div></div>

      {me && (
        <section className="t-lot on-lot" aria-label={x.yourSide} style={{ height: lotHeight }}>
          <h2 className="lot-head" style={{ height: LOT_HEAD }}>
            <FitText font="--font-sign" align="start" width={lotWidth * (me.debtChips ? 0.22 : 0.28)} height={LOT_HEAD - 3} max={18} maxLines={1}>{x.yourSide}</FitText>
            {logButton(lotWidth * (me.debtChips ? 0.3 : 0.4))}
            <Chips state={state} player={me} size={19} onOpen={() => setChipsOf(me.id)} />
            <FitText font="--font-ui" align="end" width={lotWidth * (me.debtChips ? 0.22 : 0.28)} height={LOT_HEAD - 3} max={14} maxLines={1}>{fmt(x.setsProgress, { n: completeSetCount(me, settings.allowDuplicateSets), max: settings.setsToWin })}</FitText>
          </h2>
          <div className="lot-cards">
            <Holdings
              plan={lot} bank={me.bank} width={lotWidth} fresh={fresh} pick={pickMine} drops
              onOpenSet={pickMine ? undefined : (s) => openCards(text.color(s.color), setCards(s), me)} onOpenBank={() => openCards(t.common.bank, me.bank, me)}
              onDragWild={canMoveWilds ? wildDrag.startDrag : undefined}
            />
            {dragging && isProperty(dragging) && <div className="drop-slot" data-touch-drop="new-set">{t.game.newSet}</div>}
          </div>
        </section>
      )}

      {me && (
        <section className="t-hand on-lot" data-low={(side && low) || undefined} aria-label={`${x.yourHand}, ${hand.length}`} style={{ height: wide ? lotHeight : handHeight }}>
          {held && !picked && (
            <button key={held.cards[0].id} type="button" className="undo" onClick={takeBack}><Undo2 size={17} aria-hidden="true" />{x.undo}</button>
          )}
          <Hand
            cards={hand} rack={rack} width={handWidth} selected={new Set(discarding ? chosen : [])} picked={picked?.id ?? null} quiet={!canAct} spent={canAct && left === 0 && !discarding}
            nopeId={nope} onPick={tapCard} onDragCard={dragCard}
          />
          {picked && inPlay && targets && !sheetCard && !asking && (
            <PickPanel
              card={picked} state={state} me={me} play={inPlay} targets={targets} reason={blocked(picked)} width={root.height < 700 ? 72 : root.width > 600 ? 116 : 84} minHeight={side || wide ? undefined : lotHeight}
              canBank={(!!received || (isMyTurn && !busy && left > 0)) && !isProperty(picked) && picked.value > 0} help={help} confirm={confirm}
              onChange={(change) => setPlay((p) => p && { ...p, ...change, doublers: (change.doublers ?? p.doublers).slice(0, doublersFor(state, me).length) })}
              onPlay={() => (aiming ? payload && send(picked, inPlay, payload) : playCard(picked))} onBank={() => bank(picked)} onEndTurn={canAct && left === 0 ? endTurn : undefined} onClose={received && inPlay.stage === "look" ? undefined : () => setPlay(null)}
              received={received && inPlay.stage === "look" ? nameOf(received.fromPlayerId) : undefined}
              repay={inPlay.stage === "repay" ? { holders: state.players.filter((p) => debts.includes(p.id)), to: repayTo, onTo: (id) => setAim({ player: id }), onGive: () => { setPlay(null); onRepayDebt?.(repayTo, picked.id); } } : undefined}
            />
          )}
        </section>
      )}

      {picked && inPlay && asking && targets && me && (asking === "picks"
        ? <PicksSheet key={picked.id} card={picked} state={state} targets={targets} onClose={stepBack} onDone={(picks) => act(picked, { action: picked.type, cardId: picked.id, picks }, inPlay)} />
        : <AnyColorSheet key={picked.id} card={picked} me={me} targets={targets} onClose={stepBack} onDone={(color) => act(picked, { action: "superSlyDeal", cardId: picked.id, color }, inPlay)} />)}
      {chipsOf && state.players.some((p) => p.id === chipsOf) && <ChipsSheet state={state} player={state.players.find((p) => p.id === chipsOf)!} onClose={() => setChipsOf(null)} />}
      {me && iMustAnswer && (
        <ResponseSheet key={answerKey} state={state} me={me} seconds={seconds} onPay={onPayWithCards} onAccept={onAcceptAction} onSayNo={onJustSayNo} onGiveAway={onGiveAway} />
      )}
      {me && myAssignment && !iMustAnswer && onAssignReceivedWildcard && (
        <Sheet title={t.game.assignWildcardColor}>
          <p className="sheet-p">{x.helpColor}</p>
          <ColorPicker colors={myAssignment.availableColors} player={me} onPick={(c) => onAssignReceivedWildcard(myAssignment.cardId, c)} />
        </Sheet>
      )}
      {me && sheetCard && sheetCard.kind !== "group" && (sheetCard.kind === "recolor" || hand.some((c) => c.id === sheetCard.card.id)) && (
        <ColorSheet
          card={sheetCard.card} state={state} me={me} title={sheetCard.kind === "recolor" ? t.game.changeWildcardColor : text.name(sheetCard.card)}
          current={mySets.find((s) => s.cards.some((c) => c.id === sheetCard.card.id))?.color} onClose={() => { setSheet(null); setPlay(null); }}
          onPick={(c) => {
            if (sheetCard.kind === "recolor") onRearrangeProperty?.(sheetCard.card.id, c);
            else lay(sheetCard.card, c);
            setSheet(null);
            setPlay(null);
          }}
        />
      )}
      {me && sheetCard?.kind === "group" && (
        <GroupSheet card={sheetCard.card} me={me} onClose={() => setSheet(null)} onConfirm={(color, wilds) => {
          const id = sheetCard.card.id;
          hold({
            cards: [sheetCard.card], as: "property", color,
            run: () => { onPlayToProperty(id, color, false); wilds.forEach((wild) => onRearrangeProperty?.(wild, color, false)); },
          });
          setSheet(null);
        }} />
      )}
      {looking && inspected.length > 0 && !sheetCard && (
        <Sheet title={looking.owner === playerId ? looking.title : `${nameOf(looking.owner)}: ${looking.title}`} onClose={() => setLooking(null)}>
          <div className="card-row">
            {inspected.map((c) => (
              <div key={c.id} style={{ display: "grid", gap: 8, justifyItems: "center" }}>
                <GameCard card={c} width={112} />
                {looking.owner === playerId && c.type === CardType.PropertyWildcard && canMoveWilds && (
                  <button type="button" className="btn btn-secondary" onClick={() => { setLooking(null); setSheet({ key: turnKey, card: c, kind: "recolor" }); }}>{x.changeColor}</button>
                )}
              </div>
            ))}
          </div>
        </Sheet>
      )}
      {showLog && <Sheet title={x.log} onClose={() => setShowLog(false)}><EventLog state={state} playerId={playerId} /></Sheet>}
      {showMenu && (
        <GameMenu
          state={state} onClose={() => setShowMenu(false)}
          onRules={() => { setShowMenu(false); openModal("rules"); }} onSettings={() => { setShowMenu(false); openModal("settings"); }}
          onResign={!isSpectating && !resigned && state.phase === GamePhase.Playing ? onResign : undefined}
          onLeave={resigned || isSpectating ? onGoHome : undefined}
          onDev={import.meta.env.MODE === "development" && onDevInjectCard ? () => { setShowMenu(false); setShowDev(true); } : undefined}
        />
      )}

      <CreditsModal isOpen={modal === "credits"} onClose={closeModal} />
      <GameRulesModal isOpen={modal === "rules"} onClose={closeModal} settings={settings} />
      <SettingsPanel isOpen={modal === "settings"} onClose={closeModal} sfxEnabled={sfxEnabled} onToggleSfx={toggleSfx} musicControls={musicControls} />
      {import.meta.env.MODE === "development" && onDevInjectCard && onDevGiveCompleteSet && onDevSetMoney && (
        <DevTools isOpen={showDev} onClose={() => setShowDev(false)} players={state.players} currentPlayerId={playerId} onInjectCard={onDevInjectCard} onGiveCompleteSet={onDevGiveCompleteSet} onSetMoney={onDevSetMoney} />
      )}
    </main>
  );
}
