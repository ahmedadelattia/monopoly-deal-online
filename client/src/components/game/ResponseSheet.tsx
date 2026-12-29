import { useState } from "react";
import {
  CardType,
  isNoMercy,
  mustAnswer,
  type Card,
  type ClientGameState,
  type ClientPlayer,
} from "../../types/game";
import { getQuirkySaying } from "../../utils/quirkySayings";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { payment } from "./aim";
import { Clock } from "./StatusStrip";
import { GiveAwaySheet, type GiveAway } from "./GiveAwaySheet";
import { chipsLeft, shacksAlong } from "./no-mercy";
import { answerTitle, cardOf, cardsAtStake, isCharge, rentSum, stakeText } from "./rules";

/** Shown to whoever has to answer: pay, let it happen, or say no. */
export function ResponseSheet({ state, me, seconds, onPay, onAccept, onSayNo, onGiveAway }: {
  state: ClientGameState;
  me: ClientPlayer;
  seconds: number | null;
  onPay: (ids: string[]) => void;
  onAccept: () => void;
  onSayNo: () => void;
  onGiveAway?: (gift: GiveAway) => void;
}) {
  const text = useCardText();
  const { t, soc } = text;
  const x = t.table;
  const action = state.turn?.pendingAction;
  const source = state.players.find((p) => p.id === action?.sourcePlayerId);
  const [picked, setPicked] = useState<string[]>([]);
  const [saying] = useState(() => (action && source ? getQuirkySaying(action.type, source.name, soc) : null));
  const answer = action ? mustAnswer(action, me.id) : null;
  if (!action || !answer) return null;

  const m = t.modes;
  // In No Mercy a no is a play like any other when it is one's own turn.
  const costs = isNoMercy(state.settings) && state.turn?.playerId === me.id;
  const hasNo = !!me.hand?.some((c) => c.type === CardType.JustSayNo);
  const canSayNo = hasNo && (!costs || (state.turn?.cardsPlayed ?? 0) < state.settings.movesPerTurn);
  const noNote = costs && hasNo && <p className="sheet-p">{canSayNo ? m.usesPlay : m.noPlayForNo}</p>;
  const noButton = canSayNo && (
    <button type="button" className="btn btn-lg btn-block btn-danger" onClick={onSayNo}>{text.type(CardType.JustSayNo)}</button>
  );
  const acceptButton = (
    <button type="button" className="btn btn-lg btn-block btn-primary" onClick={onAccept}>{soc ? t.socialist.comply : x.letItGo}</button>
  );
  const clock = seconds !== null && <Clock seconds={seconds} />;

  if (answer !== "action") {
    // A Just Say No aimed at this player's own card.
    const stopped = action.sourcePlayerId === me.id ? cardOf(action) : CardType.JustSayNo;
    return (
      <Sheet aside={clock} title={answerTitle(state, me.id, text)} footer={<div className="foot-row">{acceptButton}{noButton}</div>}>
        {canSayNo && <p className="sheet-p">{fmt(x.sayNoBack, { card: text.type(stopped) })}</p>}
        {noNote}
      </Sheet>
    );
  }

  if ((action.type === "repossession" || action.type === "taxCollector") && onGiveAway) {
    return <GiveAwaySheet state={state} me={me} action={action} title={answerTitle(state, me.id, text)} clock={clock} noButton={noButton} onGive={onGiveAway} />;
  }

  if (!isCharge(action)) {
    const { wanted, offered } = cardsAtStake(state, me.id);
    const row = (cards: Card[]) => <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={92} />)}</div>;
    return (
      <Sheet aside={clock} title={answerTitle(state, me.id, text)} footer={<div className="foot-row">{acceptButton}{noButton}</div>}>
        <p className="sheet-lead">{stakeText(action, source?.name ?? t.prompts.someone, wanted.length, text)}</p>
        {canSayNo && <p className="sheet-p">{x.helpSteal}</p>}
        {noNote}
        {offered.length > 0 && <h3 className="sheet-h">{x.youGive}</h3>}
        {row(wanted)}
        {offered.length > 0 && <><h3 className="sheet-h">{x.youGet}</h3>{row(offered)}</>}
        {saying && <p className="sheet-p" style={{ marginTop: 12 }}><q>{saying}</q></p>}
      </Sheet>
    );
  }

  const due = action.amount ?? 0;
  const { bank, lands, worth, total, spare, short, ready } = payment(me, due, picked);
  const all = [...bank, ...lands];
  // There is no change, so say what is being given away.
  const over = !short && spare > 0;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((i) => i !== id) : [...p, id]));
  const pile = (title: string, cards: Card[]) => cards.length > 0 && (
    <>
      <h3 className="sheet-h" style={{ textTransform: "capitalize" }}>{title}</h3>
      <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={84} selected={picked.includes(c.id)} onClick={() => toggle(c.id)} />)}</div>
    </>
  );
  // In No Mercy falling short costs a debt chip.
  const falls = !!me.debtChips && worth < due;
  const debt = falls && fmt(chipsLeft(me) > 0 ? m.shortChip : m.shortForgiven, { n: worth, name: source?.name ?? t.prompts.someone });
  const sum = rentSum(action.parts, due, text);
  const pay = soc ? t.socialist.contribute : t.prompts.pay;

  return (
    <Sheet wide aside={clock} title={answerTitle(state, me.id, text)} footer={
      <>
        <div className="pay-line" role="status">
          <strong className="sign" dir="ltr" style={{ fontSize: 24 }}>{total}M / {due}M</strong>
          <span style={{ color: over ? "var(--danger)" : "var(--ink-2)", fontWeight: 600 }}>
            {worth === 0 ? x.nothingToPay : short ? (falls ? "" : fmt(x.cantCover, { n: worth })) : over ? fmt(x.overpay, { n: spare }) : spare < 0 ? fmt(x.stillOwe, { n: -spare }) : ""}
          </span>
          {short && worth > 0 && !ready && <button type="button" className="btn btn-secondary" onClick={() => setPicked(all.map((c) => c.id))}>{x.selectAll}</button>}
        </div>
        <div className="foot-row">
          <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!ready} onClick={() => onPay(picked)}>
            {worth === 0 ? (soc ? t.socialist.nothingToContribute : t.prompts.payNothing) : total > 0 ? <>{pay} <span dir="ltr">{total}M</span></> : (soc ? t.socialist.selectResources : t.prompts.selectCards)}
          </button>
          {noButton}
        </div>
      </>
    }>
      {action.color
        ? <p className="sheet-p why"><strong>{sum || text.type(cardOf(action))}</strong> <ColorTag color={action.color} /></p>
        : <p className="sheet-p why"><strong>{fmt(m.plays, { name: source?.name ?? t.prompts.someone, card: text.type(cardOf(action)) })}</strong></p>}
      {debt && <p className="sheet-lead">{debt}</p>}
      {shacksAlong(me, picked).some((s) => s && me.properties.some((p) => p.shack === s && p.cards.some((c) => picked.includes(c.id)))) && <p className="sheet-p">{m.shackAlong}</p>}
      {noNote}
      {worth > 0 && !short && <p className="sheet-p">{x.helpPay}</p>}
      {saying && <p className="sheet-p"><q>{saying}</q></p>}
      {pile(text.vars.bank, bank)}
      {pile(text.vars.properties, lands)}
    </Sheet>
  );
}
