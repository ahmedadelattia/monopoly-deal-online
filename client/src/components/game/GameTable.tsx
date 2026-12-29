import { useCallback, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  CardType,
  GamePhase,
  PropertyColor,
  TurnPhase,
  completeSetCount,
  mustAnswer,
  openChains,
  type Card,
  type ClientGameState,
  type GameEvent,
  type PropertySet,
} from "../../types/game";
import { useSoundManager, useSoundSettings } from "../../hooks/useSoundManager";
import { useTurnTimer } from "../../hooks/useTurnTimer";
import { useGameStore } from "../../hooks/useGameStore";
import { useDeliveries } from "../../hooks/useDeliveries";
import { useHandLimit } from "../../hooks/useHandLimit";
import { useLayout, useSmallPhone } from "../../hooks/useLayout";
import { useModalParam } from "../../hooks/useModalParam";
import { usePointerCardDrag } from "../../hooks/usePointerCardDrag";
import type { TouchDropSpec } from "../../utils/drop-zone";
import { isProperty, isRainbow, useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { DevTools } from "../dev/DevTools";
import { CreditsModal } from "../common/CreditsModal";
import { GameRulesModal } from "../common/GameRulesModal";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { DeliveryScene } from "./DeliveryScene";
import { RequestBoard } from "./RequestBoard";
import { ColorPicker } from "./ColorPicker";
import { EndGameSummary } from "./EndGameSummary";
import { EventLog, Piles } from "./EventLog";
import { Hand } from "./Hand";
import { Opponents } from "./Opponents";
import { GroupSheet, PlaySheet } from "./PlaySheet";
import { ResponseSheet } from "./ResponseSheet";
import { ScrollArea } from "./ScrollArea";
import { BankBlock, BankChip, SetBlock, SetChip } from "./SetBlock";
import { SettingsPanel } from "./SettingsPanel";
import { ShareModal } from "./ShareModal";
import { StatusStrip, type TurnView } from "./StatusStrip";
import { TopBar } from "./TopBar";
import { rainbowColors, setCards, whyNot } from "./rules";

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

const FRESH: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "banked", "played"];

function LiveTable({
  gameState: state, playerId, isSpectating = false, onPlayToBank, onPlayToProperty, onPlayAction,
  onRearrangeProperty, onAssignReceivedWildcard, onEndTurn, onDiscardCards, onPayWithCards, onJustSayNo,
  onAcceptAction, onGoHome, onResign, musicControls, onDevInjectCard, onDevGiveCompleteSet, onDevSetMoney,
}: GameTableProps) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const mode = useLayout();
  const small = useSmallPhone();
  const { modal, open: openModal, close: closeModal } = useModalParam();
  const { sfxEnabled, toggleSfx } = useSoundSettings();
  const { play } = useSoundManager();
  const setToast = useGameStore((s) => s.setToast);
  const tapToConfirm = useGameStore((s) => s.tapToConfirm);

  const { turn, settings } = state;
  const meIndex = state.players.findIndex((p) => p.id === playerId);
  const me = meIndex >= 0 ? state.players[meIndex] : undefined;
  // Seated order, starting with whoever plays after you.
  const others = me ? [...state.players.slice(meIndex + 1), ...state.players.slice(0, meIndex)] : state.players;
  const hand = useMemo(() => me?.hand ?? [], [me]);
  const pending = turn?.pendingAction;
  const assignments = turn?.pendingWildcardAssignments ?? (turn?.pendingWildcardAssignment ? [turn.pendingWildcardAssignment] : []);
  const myAssignment = assignments.find((a) => a.playerId === playerId);
  const isMyTurn = !!me && turn?.playerId === playerId;
  const busy = turn?.phase === TurnPhase.ActionPending || !!pending || assignments.length > 0;
  const canAct = isMyTurn && !busy;

  const left = Math.max(0, settings.movesPerTurn - (turn?.cardsPlayed ?? 0));
  const handLimit = useHandLimit(state, playerId);
  const { excess } = handLimit;

  // Choices below belong to one turn, so they carry the turn they were made in
  // and expire with it.
  const turnKey = `${turn?.playerId}:${isMyTurn}`;
  const [pick, setPick] = useState<{ key: string; id: string } | null>(null);
  const [sheet, setSheet] = useState<{ key: string; card: Card; kind: "play" | "group" | "recolor" } | null>(null);
  const [trash, setTrash] = useState<{ key: string; ids: string[] } | null>(null);
  const [openSet, setOpenSet] = useState<PropertySet["color"] | "bank" | null>(null);
  const [dragging, setDragging] = useState<Card | null>(null);
  const [nope, setNope] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [showDev, setShowDev] = useState(false);

  const discarding = canAct && handLimit.isDiscarding;
  // While plays remain, discarding can be called off to play more cards.
  const onCancelDiscard = discarding && !handLimit.mustDiscard
    ? () => { handLimit.cancelDiscard(); setTrash(null); }
    : undefined;
  const chosen = (trash?.key === turnKey ? trash.ids : []).filter((id) => hand.some((c) => c.id === id));
  const picked = !discarding && pick ? (hand.find((c) => c.id === pick.id) ?? null) : null;
  const sheetCard = sheet && sheet.key === turnKey && canAct ? sheet : null;

  const seconds = useTurnTimer(
    pending?.responseExpiresAt ?? turn?.expiresAt ?? null, turn?.pausedTimeLeft ?? null, state.serverNow, play,
  );

  const fresh = useMemo(() => {
    const recent = (state.events).filter((e) => FRESH.includes(e.kind)).slice(-3);
    return new Set(recent.flatMap((e) => (e.cards ?? []).map((c) => c.id)));
  }, [state.events]);

  const refuse = (card: Card, reason: string) => {
    setToast(reason);
    setNope(card.id);
    play("error");
    setTimeout(() => setNope(null), 300);
  };

  const blocked = (card: Card): string | null => {
    if (!isMyTurn) return x.notYourTurn;
    if (busy) return x.othersAnswering;
    if (left === 0) return x.noPlaysLeft;
    return card.type === CardType.JustSayNo ? null : whyNot(card, state, playerId, t);
  };

  const bank = (card: Card) => {
    setPick(null);
    onPlayToBank(card.id);
  };

  /** Play a card, asking first for anything it still needs. */
  const playCard = (card: Card) => {
    const reason = blocked(card);
    if (reason) return refuse(card, reason);
    if (card.type === CardType.Money || card.type === CardType.JustSayNo) return bank(card);
    if (card.type === CardType.Property && card.colors?.[0]) {
      setPick(null);
      return onPlayToProperty(card.id, card.colors[0]);
    }
    const now: Partial<Record<CardType, string>> = { [CardType.PassGo]: "passGo", [CardType.Birthday]: "birthday" };
    if (now[card.type]) {
      setPick(null);
      return onPlayAction({ action: now[card.type], cardId: card.id });
    }
    setSheet({ key: turnKey, card, kind: "play" });
  };

  const tapCard = (card: Card) => {
    if (discarding) {
      const ids = chosen.includes(card.id)
        ? chosen.filter((id) => id !== card.id)
        : chosen.length < excess ? [...chosen, card.id] : [...chosen.slice(1), card.id];
      setTrash({ key: turnKey, ids });
      return;
    }
    if (picked?.id !== card.id) return setPick({ key: turnKey, id: card.id });
    if (tapToConfirm) playCard(card);
    else setPick(null);
  };

  const endTurn = () => {
    setPick(null);
    if (excess > 0) handLimit.startDiscard();
    else onEndTurn();
  };
  const discard = () => {
    onDiscardCards(chosen);
    onEndTurn();
    setTrash(null);
  };

  const drop = useCallback((card: Card, spec: TouchDropSpec, fromTable: boolean) => {
    if (fromTable) {
      if (spec.kind === "set") onRearrangeProperty?.(card.id, spec.color as PropertyColor);
      else if (spec.kind === "new-set") setSheet({ key: turnKey, card, kind: "recolor" });
      return;
    }
    const reason = blocked(card);
    if (spec.kind === "bank") {
      if (!isMyTurn || busy || left === 0) return refuse(card, reason ?? x.notYourTurn);
      if (isProperty(card)) return refuse(card, x.noBankProperty);
      return bank(card);
    }
    if (reason) return refuse(card, reason);
    if (spec.kind === "new-set" || !(isProperty(card) || card.type === CardType.House || card.type === CardType.Hotel)) return playCard(card);
    const color = spec.color as PropertyColor;
    if (card.type === CardType.House || card.type === CardType.Hotel) {
      return onPlayAction({ action: card.type === CardType.House ? "house" : "hotel", cardId: card.id, setColor: color });
    }
    if (color === PropertyColor.Unassigned && !isRainbow(card)) return setSheet({ key: turnKey, card, kind: "group" });
    if (card.colors?.includes(color) || isRainbow(card)) {
      setPick(null);
      return onPlayToProperty(card.id, color);
    }
    refuse(card, text.describe(card));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, turnKey]);

  const handDrag = usePointerCardDrag({
    onDrop: (card, spec) => drop(card, spec, false),
    onDragStart: (card) => { setPick(null); setDragging(card); },
    onDragEnd: () => setDragging(null),
  });
  const wildDrag = usePointerCardDrag({
    onDrop: (card, spec) => drop(card, spec, true),
    onDragStart: setDragging,
    onDragEnd: () => setDragging(null),
  });
  const dragCard = (e: PointerEvent, card: Card) => {
    if (canAct && !discarding) handDrag.startDrag(e, card);
  };

  // Whose move is it?
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? t.prompts.someone;
  const waitingOn = pending
    ? [...new Set([
        ...openChains(pending).map((c) => (c.targetPlayerId === pending.sourcePlayerId ? c.initiatorTargetId : pending.sourcePlayerId)),
        ...state.players.filter((p) => mustAnswer(pending, p.id)).map((p) => p.id),
      ])]
    : assignments.map((a) => a.playerId);
  let view: TurnView;
  if (busy && waitingOn.length > 0) view = { kind: "waiting", names: waitingOn.map(nameOf) };
  else if (!isMyTurn) view = { kind: "theirs", name: nameOf(turn?.playerId ?? "") };
  else if (discarding) view = { kind: "discard", excess, chosen: chosen.length };
  else if (excess > 0) view = { kind: "over", left, total: settings.movesPerTurn, count: hand.length, max: settings.maxHandSize };
  else view = { kind: "mine", left, total: settings.movesPerTurn };

  const mySets = me?.properties.filter((s) => s.cards.length > 0) ?? [];
  const inspected = openSet === "bank" ? (me?.bank ?? []) : mySets.filter((s) => s.color === openSet).flatMap(setCards);
  const iMustAnswer = !!pending && !!me && mustAnswer(pending, me.id) !== null;
  const delivery = useDeliveries(state, iMustAnswer);
  const resigned = me?.connected === false;
  const answerKey = pending ? `${pending.type}${pending.sourcePlayerId}${openChains(pending).map((c) => c.depth).join()}` : "";
  const selected = new Set(discarding ? chosen : picked ? [picked.id] : []);

  return (
    <main
      className={`table-root table-${mode} h-dynamic-screen no-text-select${me ? "" : " table-spectate"}`}
      onKeyDown={(e: KeyboardEvent) => { if (e.key === "Escape") setPick(null); }}
    >
      <TopBar
        roomCode={state.id} deckCount={state.deckCount} isSpectating={isSpectating}
        onLog={mode === "rail" ? undefined : () => setShowLog(true)}
        onRules={() => openModal("rules")} onSettings={() => openModal("settings")}
        onResign={!isSpectating && !resigned && state.phase === GamePhase.Playing ? onResign : undefined}
        onLeave={resigned || isSpectating ? onGoHome : undefined}
        onDev={import.meta.env.MODE === "development" && onDevInjectCard ? () => setShowDev(true) : undefined}
      />

      <div className="t-others" style={{ position: "relative" }}>
        <Opponents state={state} players={others} mode={mode} fresh={fresh} />
        {!iMustAnswer && <RequestBoard state={state} playerId={playerId} />}
        {delivery && <DeliveryScene key={delivery.id} delivery={delivery} state={state} playerId={playerId} style={{ bottom: 0 }} />}
      </div>

      <StatusStrip
        view={view} seconds={seconds} multiplier={turn?.rentMultiplier ?? 1}
        onEndTurn={endTurn} onDiscard={discard} onBack={onCancelDiscard}
      />

      {me && (
        <section className="mine t-mine on-lot" aria-label={x.yourSide}>
          <ScrollArea className="mine-scroll" style={{ height: "100%", maxHeight: "inherit" }}>
            <div className="mine-head">
              <strong>{x.yourSide}</strong>
              <span>{fmt(x.setsProgress, { n: completeSetCount(me, settings.allowDuplicateSets), max: settings.setsToWin })}</span>
            </div>
            <div className={`blocks${small ? " tight" : ""}`} style={{ "--block": small ? "82px" : mode === "rail" ? "116px" : "100px" } as React.CSSProperties}>
              {small
                ? <BankChip bank={me.bank} dropId="bank" onOpen={() => setOpenSet("bank")} />
                : <BankBlock bank={me.bank} fresh={fresh} dropId="bank" onOpen={() => setOpenSet("bank")} />}
              {mySets.map((s, i) => small ? (
                <SetChip key={`${s.color}${i}`} set={s} fresh={fresh} dropId={`set:${s.color}`} onOpen={() => setOpenSet(s.color)} />
              ) : (
                <SetBlock
                  key={`${s.color}${i}`} set={s} fresh={fresh} dropId={`set:${s.color}`} onOpen={() => setOpenSet(s.color)}
                  onDragWild={canAct && onRearrangeProperty ? wildDrag.startDrag : undefined}
                />
              ))}
              {dragging && isProperty(dragging) && <div className="drop-slot" data-touch-drop="new-set">{t.game.newSet}</div>}
            </div>
          </ScrollArea>
        </section>
      )}

      {me && (
        <section className="hand t-hand on-lot" aria-label={`${x.yourHand}, ${hand.length}`}>
          {picked && !sheetCard && (
            <Tray
              card={picked} reason={blocked(picked)} canBank={isMyTurn && !busy && left > 0 && !isProperty(picked) && picked.value > 0}
              onPlay={() => playCard(picked)} onBank={() => bank(picked)} onClose={() => setPick(null)}
            />
          )}
          <Hand cards={hand} mode={mode} selected={selected} disabledLook={!canAct} nopeId={nope} onPick={tapCard} onDragCard={dragCard} />
        </section>
      )}

      {mode === "rail" && (
        <aside className="t-rail">
          <div style={{ padding: "12px 14px" }}><Piles state={state} width={104} /></div>
          <h2>{x.log}</h2>
          <ScrollArea style={{ flex: 1 }}><div style={{ padding: "0 14px 12px" }}><EventLog state={state} /></div></ScrollArea>
        </aside>
      )}

      {me && iMustAnswer && (
        <ResponseSheet key={answerKey} state={state} me={me} seconds={seconds} onPay={onPayWithCards} onAccept={onAcceptAction} onSayNo={onJustSayNo} />
      )}
      {me && myAssignment && !iMustAnswer && onAssignReceivedWildcard && (
        <Sheet title={t.game.assignWildcardColor}>
          <p className="sheet-p">{x.helpColor}</p>
          <ColorPicker colors={myAssignment.availableColors} player={me} onPick={(c) => onAssignReceivedWildcard(myAssignment.cardId, c)} />
        </Sheet>
      )}
      {me && sheetCard?.kind === "play" && hand.some((c) => c.id === sheetCard.card.id) && (
        <PlaySheet key={sheetCard.card.id} card={sheetCard.card} state={state} me={me} onClose={() => { setSheet(null); setPick(null); }} onSend={onPlayAction} onPlace={onPlayToProperty} />
      )}
      {me && sheetCard?.kind === "group" && (
        <GroupSheet card={sheetCard.card} me={me} onClose={() => setSheet(null)} onConfirm={(color, wilds) => {
          onPlayToProperty(sheetCard.card.id, color, false);
          wilds.forEach((id) => onRearrangeProperty?.(id, color, false));
          setSheet(null);
        }} />
      )}
      {me && sheetCard?.kind === "recolor" && (
        <Sheet title={t.game.changeWildcardColor} onClose={() => setSheet(null)}>
          <ColorPicker
            colors={isRainbow(sheetCard.card) ? rainbowColors(sheetCard.card, me, settings) : (sheetCard.card.colors ?? [])} player={me}
            current={mySets.find((s) => s.cards.some((c) => c.id === sheetCard.card.id))?.color}
            onPick={(c) => { onRearrangeProperty?.(sheetCard.card.id, c); setSheet(null); }}
          />
        </Sheet>
      )}
      {openSet && inspected.length > 0 && !sheetCard && (
        <Sheet title={openSet === "bank" ? (text.soc ? t.socialist.bank : t.common.bank) : text.color(openSet)} onClose={() => setOpenSet(null)}>
          <div className="card-row">
            {inspected.map((c) => (
              <div key={c.id} style={{ display: "grid", gap: 8, justifyItems: "center" }}>
                <GameCard card={c} width={112} />
                {openSet !== "bank" && c.type === CardType.PropertyWildcard && canAct && onRearrangeProperty && (
                  <button type="button" className="btn btn-secondary" onClick={() => { setOpenSet(null); setSheet({ key: turnKey, card: c, kind: "recolor" }); }}>{x.changeColor}</button>
                )}
              </div>
            ))}
          </div>
        </Sheet>
      )}
      {showLog && mode !== "rail" && (
        <Sheet title={x.log} onClose={() => setShowLog(false)}>
          <Piles state={state} />
          <hr className="rule" />
          <EventLog state={state} />
        </Sheet>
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

/** What the tapped card does, with every choice as a labelled button. */
function Tray({ card, reason, canBank, onPlay, onBank, onClose }: {
  card: Card;
  reason: string | null;
  canBank: boolean;
  onPlay: () => void;
  onBank: () => void;
  onClose: () => void;
}) {
  const text = useCardText();
  const x = text.t.table;
  const bankOnly = card.type === CardType.Money || card.type === CardType.JustSayNo;
  return (
    <div className="tray" style={{ color: "var(--ink)" }}>
      <div role="status">
        <h3>{text.name(card)}</h3>
        <p>{text.describe(card)}</p>
        {reason && <p style={{ fontWeight: 700, color: "var(--ink)" }}>{reason}</p>}
      </div>
      <div className="tray-row">
        {!bankOnly && !reason && <button type="button" className="btn btn-primary" onClick={onPlay}>{x.play}</button>}
        {canBank && <button type="button" className={`btn ${bankOnly ? "btn-primary" : "btn-secondary"}`} onClick={onBank}>{fmt(x.bankFor, { n: card.value })}</button>}
        <button type="button" className="btn btn-quiet" onClick={onClose}>{reason && !canBank ? text.t.ui.close : text.t.common.cancel}</button>
      </div>
    </div>
  );
}
