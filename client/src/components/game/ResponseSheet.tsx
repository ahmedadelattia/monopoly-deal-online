import { useState } from "react";
import {
  CardType,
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
import { ACTION_CARD, cardsAtStake, isCharge, setCards } from "./rules";

/** Shown to whoever has to answer: pay, let it happen, or say no. */
export function ResponseSheet({ state, me, seconds, onPay, onAccept, onSayNo }: {
  state: ClientGameState;
  me: ClientPlayer;
  seconds: number | null;
  onPay: (ids: string[]) => void;
  onAccept: () => void;
  onSayNo: () => void;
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

  const canSayNo = !!me.hand?.some((c) => c.type === CardType.JustSayNo);
  const name = source?.name ?? t.prompts.someone;
  const noButton = canSayNo && (
    <button type="button" className="btn btn-lg btn-block btn-danger" onClick={onSayNo}>{text.type(CardType.JustSayNo)}</button>
  );
  const acceptButton = (
    <button type="button" className="btn btn-lg btn-block btn-primary" onClick={onAccept}>{soc ? t.socialist.comply : x.letItGo}</button>
  );
  const clock = seconds !== null && <span className={`clock${seconds <= 5 ? " low" : ""}`} style={{ float: "inline-end" }}>{seconds}</span>;

  if (answer !== "action") {
    // A Just Say No aimed at this player's own card.
    const by = state.players.find((p) => p.id === answer.targetPlayerId)?.name ?? t.prompts.someone;
    const stopped = action.sourcePlayerId === me.id ? ACTION_CARD[action.type] : CardType.JustSayNo;
    return (
      <Sheet title={fmt(x.blockedYou, { name: by, card: text.type(stopped) })} footer={<div className="foot-row">{acceptButton}{noButton}</div>}>
        {clock}
        {canSayNo && <p className="sheet-p">{fmt(x.sayNoBack, { card: text.type(stopped) })}</p>}
      </Sheet>
    );
  }

  if (!isCharge(action)) {
    const { wanted, offered } = cardsAtStake(state);
    const title = { slyDeal: x.takesCard, forceDeal: x.swapsCard, dealBreaker: x.takesSet }[action.type as "slyDeal"];
    const row = (cards: Card[]) => <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={92} />)}</div>;
    return (
      <Sheet title={fmt(title, { name })} footer={<div className="foot-row">{acceptButton}{noButton}</div>}>
        {clock}
        {offered.length > 0 && <h3 className="sheet-h">{x.youGive}</h3>}
        {row(wanted)}
        {offered.length > 0 && <><h3 className="sheet-h">{x.youGet}</h3>{row(offered)}</>}
        {saying && <p className="sheet-p" style={{ marginTop: 12 }}><q>{saying}</q></p>}
      </Sheet>
    );
  }

  const due = action.amount ?? 0;
  const bank = me.bank.filter((c) => c.value > 0).sort((a, b) => a.value - b.value);
  const lands = me.properties.flatMap(setCards).filter((c) => c.value > 0);
  const all = [...bank, ...lands];
  const worth = all.reduce((sum, c) => sum + c.value, 0);
  const chosen = all.filter((c) => picked.includes(c.id));
  const total = chosen.reduce((sum, c) => sum + c.value, 0);
  const short = worth <= due;
  const ready = worth === 0 || (short ? chosen.length === all.length : total >= due);
  const spare = total - due;
  // Dropping any one card would still cover it, so say what is being given away.
  const over = !short && spare > 0;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((i) => i !== id) : [...p, id]));
  const pile = (title: string, cards: Card[]) => cards.length > 0 && (
    <>
      <h3 className="sheet-h" style={{ textTransform: "capitalize" }}>{title}</h3>
      <div className="card-row">{cards.map((c) => <GameCard key={c.id} card={c} width={84} selected={picked.includes(c.id)} onClick={() => toggle(c.id)} />)}</div>
    </>
  );
  const pay = soc ? t.socialist.contribute : t.prompts.pay;

  return (
    <Sheet wide title={fmt(x.payTo, { name, n: due })} footer={
      <>
        <div className="pay-line" role="status">
          <strong className="sign" dir="ltr" style={{ fontSize: 24 }}>{total}M / {due}M</strong>
          <span style={{ color: over ? "var(--ink)" : "var(--ink-2)", fontWeight: 600 }}>
            {worth === 0 ? x.nothingToPay : short ? fmt(x.cantCover, { n: worth }) : over ? fmt(x.overpay, { n: spare }) : spare < 0 ? fmt(x.stillOwe, { n: -spare }) : ""}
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
      {clock}
      {action.color
        ? <p className="sheet-p">{text.type(CardType.RentDual)} <ColorTag color={action.color} /></p>
        : <p className="sheet-p">{text.type(ACTION_CARD[action.type])}</p>}
      {saying && <p className="sheet-p"><q>{saying}</q></p>}
      {pile(text.vars.bank, bank)}
      {pile(text.vars.properties, lands)}
    </Sheet>
  );
}
