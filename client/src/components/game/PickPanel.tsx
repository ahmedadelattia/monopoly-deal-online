import type { ReactNode } from "react";
import { Check } from "lucide-react";
import {
  CATEGORIES, CardType, PROPERTY_COLOR_FG, PROPERTY_COLOR_HEX, PropertyColor, RENT_VALUES, SET_SIZE, bankTotal, cardCategory, isNoMercy, isSetComplete,
  type Card, type ClientGameState, type ClientPlayer,
} from "../../types/game";
import { fmt } from "../../i18n/format";
import { isDual, isRent, useCardText, type CardText } from "../../utils/card-text";
import { GameCard } from "../cards/GameCard";
import { lookOf } from "../town/looks";
import { rentSum } from "./rules";
import { rentParts } from "../../utils/rent-calculator";
import { doublersFor, rentNow, type Play, type Targets } from "./aim";

const calcBase = (p: { base: number; house?: number; hotel?: number; shack?: number }) => p.base + (p.house ?? 0) + (p.hotel ?? 0) + (p.shack ?? 0);

/** What playing the card does, with the real numbers. */
function explain(card: Card, state: ClientGameState, me: ClientPlayer, play: Play, targets: Targets, text: CardText): string {
  const x = text.t.table;
  const have = (color: PropertyColor) => {
    const same = me.properties.filter((s) => s.color === color);
    return (same.find((s) => !isSetComplete(s)) ?? null)?.cards.length ?? 0;
  };
  const total = bankTotal(me);
  if (card.type === CardType.Money) return fmt(x.exBank, { n: total, m: total + card.value });
  if (card.type === CardType.Property && card.colors?.[0]) {
    const color = card.colors[0];
    const n = have(color) + 1;
    return fmt(x.exProperty, { n, max: SET_SIZE[color], color: text.color(color), m: RENT_VALUES[color][n - 1] });
  }
  const color = play.aim.color;
  if (isRent(card) && color) {
    const best = Math.max(...me.properties.filter((s) => s.color === color).map((s) => Math.min(s.cards.length, SET_SIZE[color])));
    const parts = rentParts(me, color);
    const total = rentNow(state, targets, play);
    const base = calcBase(parts);
    const how = rentSum({ ...parts, times: total / base }, total, text);
    const says = fmt(card.type === CardType.RentWild && !isNoMercy(state.settings) ? x.exRentOne : x.exRent, { n: best, max: SET_SIZE[color], color: text.color(color), m: total });
    return how ? `${says} (${how})` : says;
  }
  return text.describe(card, state.settings);
}

/** The picked card, grown, with what it does and every choice as a button.
 *  While a target is being picked it shrinks to one instruction. */
export function PickPanel({ card, state, me, play, targets, reason, canBank, width, minHeight, confirm, help, onChange, onPlay, onBank, onEndTurn, onClose, received, repay }: {
  card: Card;
  state: ClientGameState;
  me: ClientPlayer;
  play: Play;
  targets: Targets;
  reason: string | null;
  canBank: boolean;
  /** Width of the grown card. */
  width: number;
  minHeight?: number;
  /** Set while picking a target: what the button will do, or null when
   *  something is still missing. */
  confirm: string | null;
  help: string;
  onChange: (change: Partial<Play>) => void;
  onPlay: () => void;
  onBank: () => void;
  /** Who gave this card for a debt. It has to be used now, and costs no play. */
  received?: string;
  /** The card goes to one of these for a debt. */
  repay?: { holders: ClientPlayer[]; to: string; onTo: (id: string) => void; onGive: () => void };
  /** Given when nothing else is left to do this turn. */
  onEndTurn?: () => void;
  onClose?: () => void;
}) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const m = t.modes;
  const aiming = play.stage === "aim";
  const bankOnly = card.type === CardType.Money || card.type === CardType.JustSayNo || (!!received && card.type === CardType.GoAgain);
  const rent = isRent(card) && !reason;
  let body: ReactNode;
  if (repay) {
    const holder = repay.holders.find((p) => p.id === repay.to);
    const kind = cardCategory(card);
    const line = kind === "money" ? m.repayMoney : kind === "property" ? m.repayProperty : card.type === CardType.JustSayNo || card.type === CardType.GoAgain ? m.repayBank : m.repayAny;
    body = (
      <>
        <p role="status">{fmt(line, { name: holder?.name ?? "" })}</p>
        {repay.holders.length > 1 && (
          <>
            <p>{m.repayWho}</p>
            <div className="pick-colors">{repay.holders.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === repay.to} style={{ background: lookOf(state.players, p.id).color, color: "#fff" }} onClick={() => repay.onTo(p.id)}>
                {p.id === repay.to && <Check size={16} strokeWidth={3} aria-hidden="true" />}{p.name}
              </button>
            ))}</div>
          </>
        )}
      </>
    );
  } else if (aiming) {
    body = (
      <>
        <p role="status">{help}</p>
        {card.type === CardType.ToughLuck && (
          <div className="pick-colors plain">{CATEGORIES.map((c) => (
            <button key={c} type="button" aria-pressed={play.aim.category === c} onClick={() => onChange({ aim: { ...play.aim, category: c } })}>
              {play.aim.category === c && <Check size={16} strokeWidth={3} aria-hidden="true" />}{m.categories[c]}
            </button>
          ))}</div>
        )}
      </>
    );
  } else {
    body = (
      <>
        {received && <p><strong>{fmt(m.receivedFrom, { name: received })}</strong> {m.receivedUse}</p>}
        <p role="status">{explain(card, state, me, play, targets, text)}{reason && <strong className="pick-why">{reason}</strong>}</p>
        {rent && targets.rents.length > 1 && (
          <div className="pick-colors">
            {targets.rents.map((r) => (
              <button
                key={r.color} type="button" aria-pressed={play.aim.color === r.color} onClick={() => onChange({ aim: { ...play.aim, color: r.color } })}
                style={{ background: PROPERTY_COLOR_HEX[r.color], color: PROPERTY_COLOR_FG[r.color] }}
              >
                {play.aim.color === r.color && <Check size={16} strokeWidth={3} aria-hidden="true" />}{text.color(r.color)}
              </button>
            ))}
          </div>
        )}
        {rent && doublersFor(state, me).map((d) => {
          const on = play.doublers.includes(d.id);
          return (
            <button key={d.id} type="button" className="pick-double" role="checkbox" aria-checked={on} onClick={() => onChange({ doublers: on ? play.doublers.filter((id) => id !== d.id) : [...play.doublers, d.id] })}>
              <i>{on && <Check size={16} strokeWidth={3.5} aria-hidden="true" />}</i>{x.doubleIt}
            </button>
          );
        })}
      </>
    );
  }
  return (
    <div className="pick on-lot" data-stage={play.stage} style={aiming ? undefined : { minHeight }} role="group" aria-label={text.name(card)}>
      <GameCard card={card} width={aiming ? Math.min(width, 76) : width} />
      <div className="pick-text">
        <div className="pick-head">
          <h3 className="sign" data-long={text.name(card).split(" ").some((w) => w.length > 10) || undefined}>{text.name(card)}</h3>
          {onClose && <button type="button" className="btn btn-quiet" onClick={onClose}>{reason && !canBank ? t.ui.close : t.common.cancel}</button>}
        </div>
        {body}
      </div>
        <div className="pick-row">
          {repay ? <button type="button" className="btn btn-primary" onClick={repay.onGive}>{fmt(m.repayGive, { name: repay.holders.find((p) => p.id === repay.to)?.name ?? "" })}</button> : aiming
            ? <button type="button" className="btn btn-primary" disabled={!confirm} onClick={onPlay}>{confirm ?? x.play}</button>
            : (
              <>
                {!bankOnly && !reason && <button type="button" className="btn btn-primary" onClick={onPlay}>{rent && (isDual(card) || isNoMercy(state.settings)) ? fmt(x.charge, { n: rentNow(state, targets, play) }) : x.play}</button>}
                {canBank && <button type="button" className={`btn ${bankOnly || reason ? "btn-primary" : "btn-secondary"}`} onClick={onBank}>{fmt(x.bankFor, { n: card.value })}</button>}
              </>
            )}
          {onEndTurn && <button type="button" className="btn btn-primary" onClick={onEndTurn}>{t.game.endTurn}</button>}
        </div>
    </div>
  );
}
