import { useState, type ReactNode } from "react";
import {
  CardType,
  PropertyColor,
  bankTotal,
  type Card,
  type ClientGameState,
  type ClientPlayer,
  type PropertySet,
} from "../../types/game";
import { isRainbow, useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { SetBlock } from "./SetBlock";
import { Choice, ColorPicker } from "./ColorPicker";
import { ColorTag } from "../cards/ColorTag";
import { HouseMark } from "../town/House";
import { lookOf } from "../town/looks";
import { aimPayload, presetAim, targetsFor, type Aim } from "./aim";
import { fullSets, rainbowColors } from "./rules";

export type Send = (payload: Record<string, unknown>) => void;

const Heading = ({ children }: { children: ReactNode }) => <h3 className="sheet-h">{children}</h3>;

/** Everything about an opponent that matters when choosing one. */
function PlayerChoice({ state, player, on, onClick }: { state: ClientGameState; player: ClientPlayer; on: boolean; onClick: () => void }) {
  const text = useCardText();
  const x = text.t.table;
  return (
    <Choice on={on} onClick={onClick}>
      <span className="person-choice">
        <HouseMark look={lookOf(state.players, player.id)} size={40} />
        <span>
          <strong className="sign">{player.name}</strong>
          <span>{text.t.common.bank} <b dir="ltr">{bankTotal(player)}M</b></span>
          <span>{text.t.common.sets} <b>{fullSets(player).length}</b></span>
          <span>{fmt(x.inHand, { n: player.hand?.length ?? player.handCount })}</span>
        </span>
      </span>
    </Choice>
  );
}

function CardChoices({ cards, value, onChange }: { cards: Card[]; value?: string; onChange: (id: string) => void }) {
  return (
    <div className="card-row">
      {cards.map((c) => <GameCard key={c.id} card={c} width={92} selected={value === c.id} onClick={() => onChange(c.id)} />)}
    </div>
  );
}

const Owner = ({ state, player, children }: { state: ClientGameState; player: ClientPlayer; children: ReactNode }) => (
  <section className="owner">
    <h3><HouseMark look={lookOf(state.players, player.id)} size={28} />{player.name}</h3>
    {children}
  </section>
);

function SetChoices({ sets, on, onPick }: { sets: PropertySet[]; on?: PropertyColor; onPick: (color: PropertyColor) => void }) {
  return (
    <div className="blocks" style={{ "--block": "132px" } as React.CSSProperties}>
      {sets.map((s, i) => <div key={i} className="pick-block" data-on={on === s.color || undefined}><SetBlock set={s} onOpen={() => onPick(s.color)} /></div>)}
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
  const targets = targetsFor(card, state, me);
  const [aim, setAim] = useState<Aim>(() => presetAim(card, targets));
  const [doublers, setDoublers] = useState<string[]>([]);
  const set = (change: Aim) => setAim((a) => ({ ...a, ...change }));
  const payload = aimPayload(card, aim, targets);
  const go = () => {
    doublers.forEach((id) => onSend({ action: "doubleTheRent", cardId: id }));
    if (payload) onSend(payload);
    onClose();
  };
  const frame = (help: string, label: string, body: ReactNode, wide = false) => (
    <Sheet title={text.type(card.type)} onClose={onClose} wide={wide} footer={<button type="button" className="btn btn-lg btn-block btn-primary" disabled={!payload} onClick={go}>{label}</button>}>
      <p className="sheet-p">{help}</p>
      {body}
    </Sheet>
  );
  const people = (
    <div className="stack">{targets.players.map((p) => <PlayerChoice key={p.id} state={state} player={p} on={aim.player === p.id} onClick={() => set({ player: p.id })} />)}</div>
  );

  switch (card.type) {
    case CardType.PropertyWildcard:
      return (
        <Sheet title={text.type(card.type)} onClose={onClose}>
          <p className="sheet-p">{x.helpColor}</p>
          <ColorPicker colors={isRainbow(card) ? rainbowColors(card, me, state.settings) : (card.colors ?? [])} player={me} onPick={(c) => { onPlace(card.id, c); onClose(); }} />
        </Sheet>
      );
    case CardType.DebtCollector:
      return frame(x.helpWho, fmt(x.charge, { n: 5 }), people);
    case CardType.SlyDeal:
    case CardType.ForceDeal: {
      const swap = card.type === CardType.ForceDeal;
      return frame(swap ? x.helpSwap : x.helpSly, text.name(card), (
        <>
          {swap && (
            <>
              <Heading>{x.youGive}</Heading>
              <CardChoices cards={targets.myCards} value={aim.mine} onChange={(mine) => set({ mine })} />
              <Heading>{x.youGet}</Heading>
            </>
          )}
          {targets.cards.map(({ player, cards }) => (
            <Owner key={player.id} state={state} player={player}><CardChoices cards={cards} value={aim.theirs} onChange={(theirs) => set({ theirs })} /></Owner>
          ))}
        </>
      ), true);
    }
    case CardType.DealBreaker:
      return frame(x.helpBreaker, text.name(card), targets.sets.map(({ player, sets }) => (
        <Owner key={player.id} state={state} player={player}>
          <SetChoices sets={sets} on={aim.player === player.id ? aim.color : undefined} onPick={(color) => set({ player: player.id, color })} />
        </Owner>
      )), true);
    case CardType.House:
    case CardType.Hotel:
      return frame(`${text.describe(card)} ${x.helpBuild}`, x.play, <SetChoices sets={targets.mySets} on={aim.color} onPick={(color) => set({ color })} />);
  }

  // Rent, with any doublers played along with it.
  const left = state.settings.movesPerTurn - (state.turn?.cardsPlayed ?? 0);
  const inHand = (me.hand ?? []).filter((c) => c.type === CardType.DoubleTheRent);
  const usable = Math.min(inHand.length, left - 1);
  const factor = (state.turn?.rentMultiplier ?? 1) * 2 ** doublers.length;
  const amount = (targets.rents.find((o) => o.color === aim.color)?.rent ?? 0) * factor;
  return frame(x.helpRent, aim.color ? fmt(x.charge, { n: amount }) : t.game.selectColor, (
    <>
      <div className="stack">
        {targets.rents.map((o, i) => (
          <Choice key={o.color} on={aim.color === o.color} onClick={() => set({ color: o.color })}>
            <span className="rent-choice">
              <ColorTag color={o.color} />
              {i === 0 && targets.rents.length > 1 && <span className="tag">{t.common.best}</span>}
              <strong className="sign" dir="ltr">{o.rent * factor}M</strong>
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
                  <span className="rent-choice"><b>{text.name(c)}</b><strong className="sign" dir="ltr">×2</strong></span>
                </Choice>
              );
            })}
          </div>
        </>
      )}
      {card.type === CardType.RentWild && <><Heading>{x.helpWho}</Heading>{people}</>}
    </>
  ));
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
