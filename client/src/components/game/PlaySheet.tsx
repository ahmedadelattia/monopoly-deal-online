import { useState, type ReactNode } from "react";
import {
  CardType,
  PropertyColor,
  bankTotal,
  type Card,
  type ClientGameState,
  type ClientPlayer,
} from "../../types/game";
import { calculateRent } from "../../utils/rent-calculator";
import { isRent, isRainbow, useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { SetBlock } from "./SetBlock";
import { Choice, ColorPicker } from "./ColorPicker";
import { ColorTag } from "../cards/ColorTag";
import { COLORS, buildableSets, fullSets, looseCards, rainbowColors } from "./rules";

export type Send = (payload: Record<string, unknown>) => void;

const Heading = ({ children }: { children: ReactNode }) => <h3 className="sheet-h">{children}</h3>;

/** Everything about an opponent that matters when choosing one. */
function PlayerChoice({ player, on, onClick }: { player: ClientPlayer; on: boolean; onClick: () => void }) {
  const text = useCardText();
  const x = text.t.table;
  return (
    <Choice on={on} onClick={onClick}>
      <span style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", padding: "10px 12px", alignItems: "baseline", textAlign: "start" }}>
        <strong style={{ fontSize: 18, flex: "1 1 100%" }}>{player.name}</strong>
        <span style={{ textTransform: "capitalize" }}>{text.vars.bank}: <b dir="ltr">{bankTotal(player)}M</b></span>
        <span>{fmt(x.inHand, { n: player.hand?.length ?? player.handCount })}</span>
        <span style={{ textTransform: "capitalize" }}>{text.t.common.sets}: <b>{fullSets(player).length}</b></span>
      </span>
    </Choice>
  );
}

function CardChoices({ cards, value, onChange }: { cards: Card[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <div className="card-row">
      {cards.map((c) => <GameCard key={c.id} card={c} width={92} selected={value === c.id} onClick={() => onChange(c.id)} />)}
    </div>
  );
}

/** Asks for whatever a card still needs before it can be played, all on one
 *  sheet, with the consequence written on the button. */
export function PlaySheet({ card, state, me, onClose, onSend, onPlace }: {
  card: Card;
  state: ClientGameState;
  me: ClientPlayer;
  onClose: () => void;
  onSend: Send;
  onPlace: (cardId: string, color: PropertyColor) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const others = state.players.filter((p) => p.id !== me.id && p.connected !== false);
  const [target, setTarget] = useState<string | null>(others.length === 1 ? others[0].id : null);
  const [theirs, setTheirs] = useState<string | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [setPick, setSetPick] = useState<string | null>(null);

  const done = (payload: Record<string, unknown>) => {
    onSend(payload);
    onClose();
  };
  const frame = (title: string, body: ReactNode, label: string, ready: boolean, go: () => void, wide = false) => (
    <Sheet title={title} onClose={onClose} wide={wide} footer={<button type="button" className="btn btn-lg btn-block btn-primary" disabled={!ready} onClick={go}>{label}</button>}>
      {body}
    </Sheet>
  );

  if (isRent(card)) {
    return <RentSheet {...{ card, state, me, others, target, setTarget, onClose, onSend }} />;
  }

  if (card.type === CardType.PropertyWildcard) {
    const colors = isRainbow(card) ? rainbowColors(card, me, state.settings) : (card.colors ?? []);
    return (
      <Sheet title={text.type(card.type)} onClose={onClose}>
        <p className="sheet-p">{t.game.playAsColor}</p>
        <ColorPicker colors={colors} player={me} onPick={(c) => { onPlace(card.id, c); onClose(); }} />
      </Sheet>
    );
  }

  if (card.type === CardType.DebtCollector) {
    return frame(text.name(card), (
      <div className="stack">{others.map((p) => <PlayerChoice key={p.id} player={p} on={target === p.id} onClick={() => setTarget(p.id)} />)}</div>
    ), fmt(x.charge, { n: 5 }), !!target, () => done({ action: "debtCollector", cardId: card.id, targetPlayerId: target }));
  }

  if (card.type === CardType.SlyDeal || card.type === CardType.ForceDeal) {
    const swap = card.type === CardType.ForceDeal;
    const owner = others.find((p) => looseCards(p).some((c) => c.id === theirs));
    return frame(text.name(card), (
      <>
        {swap && (
          <>
            <Heading>{x.youGive}</Heading>
            <CardChoices cards={looseCards(me)} value={mine} onChange={setMine} />
            <hr className="rule" />
          </>
        )}
        {swap && <Heading>{x.youGet}</Heading>}
        {others.filter((p) => looseCards(p).length > 0).map((p) => (
          <div key={p.id} style={{ marginBottom: 14 }}>
            <p className="sheet-p" style={{ fontWeight: 700, color: "var(--ink)" }}>{p.name}</p>
            <CardChoices cards={looseCards(p)} value={theirs} onChange={setTheirs} />
          </div>
        ))}
      </>
    ), text.name(card), !!owner && (!swap || !!mine), () => done(swap
      ? { action: "forceDeal", cardId: card.id, myCardId: mine, targetPlayerId: owner?.id, targetCardId: theirs }
      : { action: "slyDeal", cardId: card.id, targetPlayerId: owner?.id, targetCardId: theirs }), true);
  }

  if (card.type === CardType.DealBreaker) {
    const [owner, color] = setPick?.split("|") ?? [];
    return frame(text.name(card), others.filter((p) => fullSets(p).length > 0).map((p) => (
      <div key={p.id} style={{ marginBottom: 14 }}>
        <p className="sheet-p" style={{ fontWeight: 700, color: "var(--ink)" }}>{p.name}</p>
        <div className="blocks" style={{ "--block": "128px" } as React.CSSProperties}>
          {fullSets(p).map((s, i) => {
            const key = `${p.id}|${s.color}|${i}`;
            return <div key={key} className="pick-block" data-on={setPick === key || undefined}><SetBlock set={s} nameRoom={92} onOpen={() => setSetPick(key)} /></div>;
          })}
        </div>
      </div>
    )), text.name(card), !!setPick, () => done({ action: "dealBreaker", cardId: card.id, targetPlayerId: owner, targetSetColor: color }), true);
  }

  // House or Hotel.
  const sets = buildableSets(me, card.type, state.settings);
  return frame(text.name(card), (
    <>
      <p className="sheet-p">{text.describe(card)}</p>
      <div className="blocks" style={{ "--block": "128px" } as React.CSSProperties}>
        {sets.map((s, i) => <div key={i} className="pick-block" data-on={setPick === s.color || undefined}><SetBlock set={s} nameRoom={92} onOpen={() => setSetPick(s.color)} /></div>)}
      </div>
    </>
  ), x.play, !!setPick, () => done({ action: card.type === CardType.House ? "house" : "hotel", cardId: card.id, setColor: setPick }));
}

function RentSheet({ card, state, me, others, target, setTarget, onClose, onSend }: {
  card: Card;
  state: ClientGameState;
  me: ClientPlayer;
  others: ClientPlayer[];
  target: string | null;
  setTarget: (id: string) => void;
  onClose: () => void;
  onSend: Send;
}) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const wild = card.type === CardType.RentWild;
  const options = (wild ? COLORS : (card.colors ?? []))
    .map((color) => ({ color, rent: calculateRent(me, color) }))
    .filter((o) => o.rent > 0)
    .sort((a, b) => b.rent - a.rent);
  const [color, setColor] = useState<PropertyColor | null>(options.length === 1 ? options[0].color : null);
  const [doublers, setDoublers] = useState<string[]>([]);

  const left = state.settings.movesPerTurn - (state.turn?.cardsPlayed ?? 0);
  const inHand = (me.hand ?? []).filter((c) => c.type === CardType.DoubleTheRent);
  const usable = Math.min(inHand.length, left - 1);
  const factor = (state.turn?.rentMultiplier ?? 1) * 2 ** doublers.length;
  const amount = (options.find((o) => o.color === color)?.rent ?? 0) * factor;
  const ready = !!color && (!wild || !!target);

  const go = () => {
    doublers.forEach((id) => onSend({ action: "doubleTheRent", cardId: id }));
    onSend(wild
      ? { action: "rentWild", cardId: card.id, color, targetPlayerId: target }
      : { action: "rentDual", cardId: card.id, color });
    onClose();
  };

  return (
    <Sheet title={text.type(card.type)} onClose={onClose} footer={
      <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!ready} onClick={go}>
        {color ? fmt(x.charge, { n: amount }) : t.game.selectColor}
      </button>
    }>
      <div className="stack">
        {options.map((o, i) => (
          <Choice key={o.color} on={color === o.color} onClick={() => setColor(o.color)}>
            <span style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px" }}>
              <ColorTag color={o.color} />
              {i === 0 && options.length > 1 && <span className="tag tag-warn">{t.common.best}</span>}
              <strong className="sign" style={{ marginInlineStart: "auto", fontSize: 24 }} dir="ltr">{o.rent * factor}M</strong>
            </span>
          </Choice>
        ))}
      </div>
      {usable > 0 && (
        <>
          <Heading>{text.type(CardType.DoubleTheRent)}</Heading>
          <p className="sheet-p">{x.doublerNote}</p>
          <div className="stack">
            {inHand.map((c) => {
              const on = doublers.includes(c.id);
              return (
                <Choice key={c.id} on={on} disabled={!on && doublers.length >= usable} onClick={() => setDoublers((d) => (on ? d.filter((id) => id !== c.id) : [...d, c.id]))}>
                  <span style={{ display: "flex", justifyContent: "space-between", padding: "12px", fontWeight: 700 }}>
                    <span>{text.name(c)}</span><span dir="ltr">×2</span>
                  </span>
                </Choice>
              );
            })}
          </div>
        </>
      )}
      {wild && (
        <>
          <Heading>{t.game.selectPlayer}</Heading>
          <div className="stack">{others.map((p) => <PlayerChoice key={p.id} player={p} on={target === p.id} onClick={() => setTarget(p.id)} />)}</div>
        </>
      )}
    </Sheet>
  );
}

/** Places a property and gathers undecided rainbow wildcards into its set. */
export function GroupSheet({ card, me, onClose, onConfirm }: {
  card: Card;
  me: ClientPlayer;
  onClose: () => void;
  onConfirm: (color: PropertyColor, wildcardIds: string[]) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const wilds = me.properties.find((s) => s.color === PropertyColor.Unassigned)?.cards ?? [];
  const only = card.colors?.length === 1 ? card.colors[0] : null;
  const [color, setColor] = useState<PropertyColor | null>(only);
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <Sheet title={t.game.groupWithRainbow} onClose={onClose} footer={
      <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!color} onClick={() => color && onConfirm(color, picked)}>{t.table.play}</button>
    }>
      {!only && (
        <>
          <p className="sheet-p">{t.game.playAsColor}</p>
          <div className="stack">
            {(card.colors ?? []).filter((c) => c !== PropertyColor.Unassigned).map((c) => (
              <Choice key={c} on={color === c} onClick={() => setColor(c)}><span style={{ padding: 12, display: "block", textAlign: "start" }}><ColorTag color={c} /></span></Choice>
            ))}
          </div>
        </>
      )}
      <p className="sheet-p" style={{ marginTop: 12 }}>{t.game.howManyRainbow}</p>
      <div className="card-row">
        {wilds.map((w) => (
          <GameCard key={w.id} card={w} width={92} selected={picked.includes(w.id)} onClick={() => setPicked((p) => (p.includes(w.id) ? p.filter((i) => i !== w.id) : [...p, w.id]))} />
        ))}
      </div>
    </Sheet>
  );
}
